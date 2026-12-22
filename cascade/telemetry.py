"""Append-only observations. An external collector can push batches without submitting a plan."""

import json
from datetime import UTC, datetime
from typing import Annotated, Literal
from uuid import UUID, uuid5

from fastapi import Depends, HTTPException, Query
from pydantic import AwareDatetime, Field, model_validator

from .controls import throttle
from .water import Name, Record, Segment, signals


class Observation(Record):
    id: UUID
    project: Name
    origin: Literal["synthetic", "observed"]
    source: Name
    quality: Literal["good", "suspect", "fault"]
    observed_at: AwareDatetime
    segment: Segment
    threshold_bar: float = Field(gt=0, le=30)
    major_lps: float = Field(gt=0)
    window_min: int = Field(ge=1, le=1440)
    field_confirmed: Literal[False] = False
    pressure_unit: Literal["bar"]
    flow_unit: Literal["L/s"]

    @model_validator(mode="after")
    def valid(self):
        self.observed_at = self.observed_at.astimezone(UTC)
        if self.observed_at > datetime.now(UTC):
            raise ValueError("Future observation")
        if self.origin == "observed":
            needed = {
                "baseline_bar",
                "previous_bar",
                "minutes",
                "state",
                "branches_lps",
                "tank_fill_lps",
                "tolerance_lps",
            }
            if not needed <= self.segment.model_fields_set:
                raise ValueError("Supply measured context and tolerance explicitly")
        return self


class Batch(Record):
    readings: list[Observation] = Field(min_length=1, max_length=100)


def store(db, reading):
    data = reading.model_dump_json()
    args = (
        str(reading.id),
        reading.project,
        reading.segment.sensor,
        reading.observed_at.isoformat(timespec="microseconds"),
        reading.origin,
        data,
    )
    if db.execute(
        "INSERT OR IGNORE INTO observations(id,project,sensor,observed,origin,data) VALUES(?,?,?,?,?,?)",
        args,
    ).rowcount:
        return 1
    if (
        db.execute("SELECT data FROM observations WHERE id=?", args[:1]).fetchone()[0]
        != data
    ):
        raise HTTPException(409, "Observation ID conflict")
    return 0


def record_scenario(db, x, event):
    for s in x.segments:
        store(
            db,
            Observation(
                id=uuid5(event, s.sensor),
                project=x.project,
                origin="synthetic",
                source="planning scenario",
                quality="fault" if s.state in ("fault", "stuck") else "good",
                observed_at=x.observed_at,
                segment=s,
                threshold_bar=x.threshold_bar,
                major_lps=x.major_lps,
                window_min=x.window_min,
                pressure_unit="bar",
                flow_unit="L/s",
            ),
        )


def describe(row):
    obs = json.loads(row["data"])

    stale = (
        datetime.now(UTC) - datetime.fromisoformat(row["observed"])
    ).total_seconds() > 3600
    reading = Observation.model_validate(obs)
    result = signals(reading, [reading.segment], reading.quality)[0]
    result.pop("isolation_candidates")
    valid = result["status"] != "sensor warning"
    return {
        **obs,
        "received_utc": row["received"],
        "stale": stale,
        "usable": valid,
        "analysis": result,
    }


def mount_telemetry(app, official, write):
    @app.post("/water/readings")
    def ingest(batch: Batch, user: Annotated[dict, Depends(write)]):
        log = app.state.ledger
        throttle(log, "readings:" + user["user"], 60)
        with log.connect() as db:
            count = sum(store(db, r) for r in batch.readings)
        return {"inserted": count, "duplicates": len(batch.readings) - count}

    @app.get("/water/readings", dependencies=[Depends(official)])
    def history(
        project: Name,
        origin: Literal["synthetic", "observed"],
        sensor: Name | None = None,
        since: AwareDatetime | None = None,
        limit: int = Query(100, ge=1, le=500),
        offset: int = Query(0, ge=0),
    ):
        start = (
            since.astimezone(UTC).isoformat(timespec="microseconds") if since else ""
        )
        with app.state.ledger.connect() as db:
            return [
                describe(r)
                for r in db.execute(
                    """SELECT * FROM observations WHERE project=? AND origin=? AND (? IS NULL OR sensor=?) AND observed>=? ORDER BY observed DESC,rowid DESC LIMIT ? OFFSET ?""",
                    (project, origin, sensor, sensor, start, limit, offset),
                )
            ]

    @app.get("/water/network", dependencies=[Depends(official)])
    def network(project: Name, origin: Literal["synthetic", "observed"]):
        with app.state.ledger.connect() as db:
            items = [
                describe(r)
                for r in db.execute(
                    """SELECT * FROM (SELECT *,row_number() OVER (PARTITION BY sensor ORDER BY observed DESC,rowid DESC) AS rank FROM observations WHERE project=? AND origin=?) WHERE rank=1""",
                    (project, origin),
                )
                if r["rank"] == 1
            ]
        features = []
        missing = []
        for item in items:
            seg = item["segment"]
            geometry = seg.pop("geometry")
            if not geometry:
                missing.append(seg["sensor"])
            features.append(
                {
                    "type": "Feature",
                    "id": seg["sensor"],
                    "properties": item,
                    "geometry": {"type": "LineString", "coordinates": geometry}
                    if geometry
                    else None,
                }
            )
        return {
            "type": "FeatureCollection",
            "features": features,
            "missing_geometry": missing,
        }
