"""Daily, operator-selected Pune cost assumptions for new incident simulations."""

import asyncio
import json
import logging
import os
import sqlite3
from datetime import UTC, datetime, timedelta

import httpx
from pydantic import BaseModel, ConfigDict, Field, PositiveFloat


class Rates(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, strict=True)
    water_rs_m3: PositiveFloat = 12
    supply_rs_person_point_hour: PositiveFloat = 0.003
    traffic_rs_point_hour: PositiveFloat = 12
    complaint_rs_hour: PositiveFloat = 45
    severity_rs_point: PositiveFloat = 250
    baseline_hours: PositiveFloat = 12
    residual_fraction: float = Field(default=0.25, ge=0, le=1)
    immediate_rs: PositiveFloat = 25000
    off_peak_rs: PositiveFloat = 12000


def validate(data, now):
    if data["city"] != "Pune" or data["currency"] != "INR":
        raise ValueError("Wrong market")
    stamp = datetime.fromisoformat(data["as_of"])
    if not timedelta() <= now - stamp <= timedelta(days=30):
        raise ValueError("Invalid rate date")
    rates = Rates.model_validate(data["rates"])
    if not rates.model_fields_set or max(rates.model_dump().values()) > 10000000:
        raise ValueError("Invalid rates")
    if rates.baseline_hours > 720:
        raise ValueError("Invalid horizon")
    return rates


def snapshot(ledger):
    url = os.getenv("SAVINGS_FEED_URL", "").strip()
    if url:
        with ledger.connect() as db:
            row = db.execute(
                "SELECT payload, checked FROM savings_feed WHERE url=?", (url,)
            ).fetchone()
        if row:
            try:
                data = json.loads(row[0])
                rates = validate(data, datetime.now(UTC))
                return rates, {
                    "source": httpx.URL(url).host,
                    "asOf": data["as_of"],
                    "checked": row[1],
                    "supplied": sorted(rates.model_fields_set),
                }
            except (ValueError, KeyError, TypeError):
                pass
    return Rates(), {"source": "Simulation defaults", "supplied": []}


async def worker(ledger):
    url = os.getenv("SAVINGS_FEED_URL", "").strip()
    if not url:
        return
    while True:
        try:
            with ledger.connect() as db:
                row = db.execute(
                    "SELECT checked FROM savings_feed WHERE url=?", (url,)
                ).fetchone()
            if row:
                delay = (
                    datetime.fromisoformat(row[0])
                    + timedelta(days=1)
                    - datetime.now(UTC)
                ).total_seconds()
                if delay > 0:
                    await asyncio.sleep(delay)
            if not url.startswith("https://"):
                raise ValueError("HTTPS required")
            async with httpx.AsyncClient(timeout=12) as client:
                response = await client.get(url)
                response.raise_for_status()
                data = response.json()
            now = datetime.now(UTC)
            validate(data, now)
            with ledger.connect() as db:
                db.execute(
                    "INSERT OR REPLACE INTO savings_feed VALUES (?,?,?)",
                    (url, json.dumps(data), now.isoformat()),
                )
                db.commit()
        except (
            httpx.HTTPError,
            httpx.InvalidURL,
            sqlite3.Error,
            ValueError,
            TypeError,
            KeyError,
            OverflowError,
        ) as exc:
            logging.getLogger(__name__).warning(
                "Savings refresh failed (%s), retry in one hour", type(exc).__name__
            )
            await asyncio.sleep(3600)
