"""Scenario engine. Reservoir volumes in MCM, pipeline rates in L/s."""

from datetime import UTC, date, datetime
from typing import Annotated, Literal

from pydantic import AwareDatetime, Field, model_validator

from .network import Pipe, Point, hydraulic_check
from .planning import Percent, Record

Number = Annotated[float, Field(ge=0, le=1e7, allow_inf_nan=False)]
Name = Annotated[str, Field(pattern=r"^[A-Za-z0-9 ._-]{1,50}$")]


class Segment(Record):
    pipe: Pipe | None = None
    geometry: list[Point] | None = Field(default=None, min_length=2, max_length=500)
    sensor: Name
    upstream: Name
    downstream: Name
    zone: Name
    road: Name
    valves: list[Name]
    baseline_bar: Number = 5
    previous_bar: Number = 5
    pressure_bar: Number | None = None
    inlet_lps: Number | None = None
    outlet_lps: Number | None = None
    branches_lps: Number = 0
    tank_fill_lps: Number = 0
    tolerance_lps: Number = 2
    minutes: int = Field(default=60, ge=1, le=1440)
    state: Literal[
        "steady", "pump", "valve", "shutdown", "demand", "elevation", "fault", "stuck"
    ] = "steady"
    residual_bar: Number = 3
    minimum_bar: Number = 2
    population: int = Field(default=1000, ge=0)
    hospital: bool = False


class Unit(Record):
    service: Literal["hospital", "ambulance", "police"]
    name: Name
    available: bool
    travel_min: Number


class Zone(Record):
    domestic_m3: Number
    other_m3: Number
    stored_m3: Number
    capacity_m3: Number
    baseline_m3: Number

    @model_validator(mode="after")
    def valid(self):
        if self.stored_m3 > self.capacity_m3:
            raise ValueError("Tank exceeds capacity")
        return self


class Scenario(Record):
    source: Literal["synthetic"] = "synthetic"
    supply_node: Name = "A"
    supply_bar: float | None = Field(default=None, gt=0, le=100)
    max_reduction_bar: float = Field(default=0, ge=0, le=10)
    observed_at: AwareDatetime
    level_m: Number | None = None
    catchment_km2: Number = 0
    rainfall_mm: list[Number] | None = None
    runoff_pct: Percent = 30
    zones: dict[Name, Zone] = Field(default_factory=dict)
    units: list[Unit] = Field(default_factory=list, max_length=100)
    queue_min: Number = 0
    service_window_min: Number = 120
    traffic_during_pct: Percent | None = None
    authority_source: Name = "Illustrative local rules"
    treated_window_hours: Number = 24
    area: Name = "MG Road"
    objective: Name = "Prepare water response"
    project: Name = "Demo Dam"
    policy: Name = "Demo-v1"
    effective: date = date(2025, 1, 1)
    unit: Literal["MCM", "TMC"] = "MCM"
    storage: Number
    capacity: Number = Field(default=100, gt=0)
    dead: Number = 5
    reserve: Number = 10
    committed: Number = 1
    measured_previous_release: Number = 0
    surface_km2: Number = 10
    evaporation_mm: Number = 100
    inflow: list[Number] = Field(min_length=1, max_length=12)
    demand: dict[Name, Number] = Field(
        default_factory=lambda: {
            "domestic": 4,
            "agriculture": 3,
            "industry": 2,
            "other": 1,
        }
    )
    priority: list[Name] = Field(
        default_factory=lambda: ["domestic", "agriculture", "industry", "other"]
    )
    entitlement: dict[Name, Number] = Field(
        default_factory=lambda: {
            "domestic": 4,
            "agriculture": 3,
            "industry": 2,
            "other": 1,
        }
    )
    essential: Number = 3
    segments: list[Segment] = Field(min_length=1, max_length=20)
    threshold_bar: Number = Field(default=1, gt=0, le=30)
    major_lps: Number = Field(default=30, gt=0)
    window_min: int = Field(default=15, ge=1, le=1440)
    treated_mcm: Number = 0.5
    permitted: bool = True
    quality: Literal["industrial", "unknown"] = "industrial"
    distance_km: Number = 3
    connected: bool = True
    delivery_cost: Number = 20
    budget: Number = 40
    recycling_pct: Percent | None = None
    roof_m2: Number = 500
    rain_mm: Number = 40
    daily_m3: Number = 100
    baseline_m3: Number = 90
    tank_m3: Number = 80
    tank_capacity: Number = 120
    tankers: int = Field(default=4, ge=0, le=100)
    truck_m3: Number = 10
    routes_min: dict[Name, Number] = Field(
        default_factory=lambda: {"East": 30, "West": 50}
    )
    restricted: list[Name] = Field(default_factory=list)
    emergency_access: bool = True
    crew_available: bool = True
    congestion: Percent = 80
    off_peak: Percent = 25
    reports: int = Field(default=0, ge=0)
    field_confirmed: bool = False

    @model_validator(mode="after")
    def limits(self):
        if self.dead + self.reserve > self.capacity:
            raise ValueError("Dead storage plus reserve cannot exceed capacity.")
        if not self.dead <= self.storage <= self.capacity:
            raise ValueError("Stored volume must be between dead storage and capacity.")
        if max(self.inflow) > self.capacity:
            raise ValueError(
                "Each monthly inflow must be within this model's capacity limit."
            )
        if self.tank_m3 > self.tank_capacity:
            raise ValueError("Tank contents exceed tank capacity.")
        if (
            set(self.priority) != set(self.demand)
            or len(self.priority) != len(self.demand)
            or set(self.entitlement) != set(self.demand)
            or self.essential
            > min(self.demand.get("domestic", -1), self.entitlement.get("domestic", -1))
            or self.effective > self.observed_at.date()
        ):
            raise ValueError("Check policy date, sector coverage and domestic floor")
        if self.rainfall_mm is not None and (
            len(self.rainfall_mm) != len(self.inflow)
            or not self.catchment_km2
            or any(
                v
                + mm * self.catchment_km2 * 0.001 * self.runoff_pct / 100 / factor(self)
                > self.capacity
                for v, mm in zip(self.inflow, self.rainfall_mm, strict=True)
            )
        ):
            raise ValueError("Provide matching runoff series within capacity")
        if len({(s.upstream, s.downstream) for s in self.segments}) != len(
            self.segments
        ):
            raise ValueError("One boundary pair per segment")
        if len({s.sensor for s in self.segments}) != len(self.segments):
            raise ValueError("Duplicate sensor")
        return self


def demo(kind):
    return Scenario(
        observed_at=datetime.now(UTC),
        supply_bar=5,
        max_reduction_bar=0.25,
        units=[
            Unit(service=service, name=f"Demo {i}", travel_min=t, available=True)
            for i, (service, t) in enumerate(
                [("ambulance", 12), ("hospital", 18), ("police", 8), ("ambulance", 22)]
            )
        ],
        storage=80 if kind == "leak" else 32,
        inflow=[2, 3, 9, 12],
        reports=0 if kind == "dam" else 3,
        segments=[
            Segment(
                sensor="S1",
                geometry=[(73.8, 18.5), (73.801, 18.5)],
                pipe=Pipe(
                    length_m=110,
                    diameter_mm=450,
                    roughness_c=120,
                    rise_m=1,
                    demand_lps=5,
                    max_bar=7,
                    alternative_bar=3,
                    alternative_supply_lps=5,
                ),
                upstream="A",
                downstream="B",
                zone="North",
                road="Park Rd",
                valves=["V1", "V2"],
                pressure_bar=5,
                inlet_lps=110,
                outlet_lps=110,
            ),
            Segment(
                sensor="S2",
                geometry=[(73.801, 18.5), (73.802, 18.5)],
                pipe=Pipe(
                    length_m=110,
                    diameter_mm=450,
                    roughness_c=120,
                    rise_m=0,
                    demand_lps=40,
                    max_bar=7,
                    alternative_bar=3,
                    alternative_supply_lps=40,
                ),
                upstream="B",
                downstream="C",
                zone="Central",
                road="MG Road",
                valves=["V2", "V3"],
                pressure_bar=5 if kind == "dam" else 2,
                inlet_lps=110,
                outlet_lps=110 if kind == "dam" else 40,
                hospital=True,
            ),
        ],
    )


def stale(x):
    return not 0 <= (datetime.now(UTC) - x.observed_at).total_seconds() <= 3600


def signals(x, segments, sensor_quality="good"):
    rows = []
    for s in segments:
        issues = []
        if stale(x):
            issues.append("Reading is older than one hour or dated in the future.")
        if sensor_quality != "good" or s.state in ("fault", "stuck"):
            issues.append("Sensor quality is unreliable.")
        missing = [
            label
            for label, v in (
                ("pressure", s.pressure_bar),
                ("inlet flow", s.inlet_lps),
                ("outlet flow", s.outlet_lps),
            )
            if v is None
        ]
        if missing:
            issues.append("Missing " + ", ".join(missing) + ".")
        if not 0 < s.baseline_bar <= 30 or any(
            v is not None and v > 30 for v in (s.pressure_bar, s.previous_bar)
        ):
            issues.append("Pressure exceeds the model range or baseline is zero.")
        difference = (
            None
            if s.inlet_lps is None or s.outlet_lps is None
            else s.inlet_lps - s.outlet_lps - s.branches_lps - s.tank_fill_lps
        )
        if difference is not None and difference < -s.tolerance_lps:
            issues.append(
                "Outgoing and accounted flows exceed the inlet beyond meter tolerance."
            )
        bad = bool(issues)
        drop = 0 if bad else s.baseline_bar - s.pressure_bar
        rate = 0 if bad else max(0, difference)
        pressure_flag = drop >= x.threshold_bar
        leak = (
            not bad
            and s.minutes >= x.window_min
            and pressure_flag
            and rate > s.tolerance_lps
            and s.state == "steady"
        )
        if not bad:
            if s.state != "steady":
                issues.append(
                    "Operating conditions changed. Recheck during steady operation."
                )
            if s.minutes < x.window_min and (pressure_flag or rate > s.tolerance_lps):
                issues.append("Observation is shorter than the required window.")
            if pressure_flag and rate <= s.tolerance_lps:
                issues.append(
                    "Pressure dropped but the flow difference is within tolerance."
                )
            if not pressure_flag and rate > s.tolerance_lps:
                issues.append("Unexplained flow without a matching pressure drop.")
        status = (
            "sensor warning"
            if bad
            else ("field confirmed" if x.field_confirmed else "suspected")
            if leak
            else "investigate"
            if issues
            else "normal"
        )
        severity = (
            (
                "high"
                if rate >= x.major_lps
                or s.hospital
                or s.population >= 10000
                or drop >= 3
                else "low"
            )
            if leak
            else "unclassified"
        )
        rows.append(
            {
                "issues": issues,
                "baseline_bar": s.baseline_bar,
                "branches_lps": s.branches_lps,
                "tank_fill_lps": s.tank_fill_lps,
                "tolerance_lps": s.tolerance_lps,
                "threshold_bar": x.threshold_bar,
                "window_min": x.window_min,
                "major_lps": x.major_lps,
                "state": s.state,
                "segment": s.upstream + " → " + s.downstream,
                "sensor": s.sensor,
                "zone": s.zone,
                "road": s.road,
                "status": status,
                "severity": severity,
                "confidence": "high"
                if leak
                else "limited"
                if status != "normal"
                else "baseline",
                "evidence": [s.state, s.minutes, s.pressure_bar, rate],
                "pressure_bar": [s.previous_bar, s.pressure_bar],
                "flow_lps": [s.inlet_lps, s.outlet_lps],
                "observation_min": s.minutes,
                "drop_bar": None if bad else drop,
                "bar_per_min": None
                if bad
                else (s.pressure_bar - s.previous_bar) / s.minutes,
                "imbalance_lps": None if bad else rate,
                "loss_lps": rate if leak else 0,
                "loss_m3": rate * s.minutes * 0.06 if leak else 0,
                "range_m3": [
                    (rate + k * s.tolerance_lps) * s.minutes * 0.06 for k in (-1, 1)
                ]
                if leak
                else None,
                "isolation_candidates": s.valves
                if leak and s.residual_bar >= s.minimum_bar and len(set(s.valves)) >= 2
                else [],
                "pressure": "Hold pending engineering review",
                "hospital": s.hospital,
                "population": s.population,
            }
        )
    rows.sort(
        key=lambda r: (
            r["severity"] == "high",
            r["loss_lps"],
            r["status"] != "normal",
            r["population"],
        ),
        reverse=True,
    )
    return rows


def inspect_pipe(x):
    rows = signals(x, x.segments)
    network = hydraulic_check(x, rows)
    warning = any(r["status"] in ("sensor warning", "investigate") for r in rows)
    for row in rows:
        if network["blocked"] or warning:
            row["isolation_candidates"] = []
        elif network["reduction_limit_bar"] and not any(
            r["status"] in ("sensor warning", "investigate") for r in rows
        ):
            row["pressure"] = (
                f"Review a reduction of at most {network['reduction_limit_bar']:.3f} bar in the modeled supply tree"
            )
    return {
        "hydraulics": network,
        "candidates": rows,
        "loss_lps": sum(r["loss_lps"] for r in rows),
        "warning": warning,
        "observed_at": x.observed_at.isoformat(),
        "next": "Field inspection and repair review"
        if rows[0]["loss_lps"]
        else "Check telemetry"
        if any(r["status"] != "normal" for r in rows)
        else "Monitor",
    }


def reuse(x):
    ok = (
        x.permitted
        and x.treated_window_hours > 0
        and x.connected
        and x.quality == "industrial"
        and x.distance_km <= 10
        and x.delivery_cost <= x.budget
        and not stale(x)
    )
    return {
        "industrial_mcm": min(x.treated_mcm, x.demand.get("industry", 0) * factor(x))
        if ok
        else 0,
        "eligible": ok,
        "groundwater": "requires authority verification",
        "rain_capture_m3": x.roof_m2 * x.rain_mm * 0.0008,
        "recycling_pct": x.recycling_pct,
        "above_baseline_m3": max(0, x.daily_m3 - x.baseline_m3),
    }


def factor(x):
    return 28.316846592 if x.unit == "TMC" else 1


def forecast(x, pipe, supply):
    if stale(x):
        return {"warning": "Stale or future observation. Refresh before planning."}
    f = factor(x)
    scenarios = {}
    for label, rain, growth, hours in [
        ("normal", 1, 1, 24),
        ("delayed", 0.4, 1, 24),
        ("drought", 0.1, 1, 24),
        ("growth", 1, 1.25, 24),
        ("unrepaired", 1, 1, 720),
    ]:
        live = (x.storage - x.dead) * f
        reserve = x.reserve * f
        limit = (x.capacity - x.dead) * f
        months = []
        for m, v in enumerate(x.inflow, 1):
            evaporation = x.surface_km2 * x.evaporation_mm * 0.001
            loss = (
                pipe["loss_lps"] * 0.0000036 * (hours if m == 1 or hours == 720 else 0)
            )
            runoff = (
                x.rainfall_mm[m - 1] * x.catchment_km2 * 0.001 * x.runoff_pct / 100
                if x.rainfall_mm
                else 0
            )
            inflow = (v * f + runoff) * rain
            # Carry actual live volume. A depleted reserve is a shortfall,
            # never a negative opening balance or a debt on future inflow.
            opening = max(0, live - reserve)
            requested_losses = evaporation + loss
            evaporation = min(evaporation, live + inflow)
            loss = min(loss, max(0, live + inflow - evaporation))
            after_losses = max(0, live + inflow - evaporation - loss)
            available = max(0, after_losses - reserve)
            committed = min(max(0, available), x.committed * f)
            demand = {
                k: max(
                    0,
                    d * f * growth
                    - (supply["industrial_mcm"] if k == "industry" else 0),
                )
                for k, d in x.demand.items()
            }
            remaining = max(0, available - committed)
            alloc = {k: 0 for k in demand}
            alloc["domestic"] = min(remaining, x.essential * f)
            remaining -= alloc["domestic"]
            for k in x.priority:
                amount = min(remaining, min(demand[k], x.entitlement[k] * f) - alloc[k])
                alloc[k] += amount
                remaining -= amount
            net = max(0, after_losses - committed - sum(alloc.values()))
            closing_live = min(net, limit)
            closing = max(0, closing_live - reserve)
            shortfall = max(0, reserve - closing_live)
            unmet_losses = max(0, requested_losses - (live + inflow))
            shortage = {k: demand[k] - alloc[k] for k in demand}
            months.append(
                {
                    "month": m,
                    "opening": opening,
                    "inflow": inflow,
                    "evaporation": evaporation,
                    "loss": loss,
                    "committed": committed,
                    "unmet_commitment": x.committed * f - committed,
                    "allocation": alloc,
                    "demand": demand,
                    "shortage": shortage,
                    "deficit": sum(shortage.values()),
                    "reserve_risk": shortfall > 1e-9
                    or available + 1e-9 < x.committed * f + sum(demand.values()),
                    "reserve_draw": max(0, min(live, reserve) - closing_live),
                    "reserve_shortfall": shortfall,
                    "opening_live": live,
                    "closing_live": closing_live,
                    "unmet_losses": unmet_losses,
                    "spill": net - closing_live,
                    "closing": closing,
                    "essential_gap": max(0, x.essential * f - alloc["domestic"]),
                }
            )
            live = closing_live
        scenarios[label] = months
    cuts = [
        {
            "month": r["month"],
            "zone": x.area,
            "duration_days": 30,
            "phase": "voluntary" if r["deficit"] < 2 else "restriction review",
            "target_reduction_mcm": min(
                r["deficit"], sum(r["demand"].values()) - x.essential * f
            ),
            "potential_savings_mcm": min(
                r["deficit"], max(0, sum(r["allocation"].values()) - x.essential * f)
            ),
            "essential_gap": r["essential_gap"],
        }
        for r in scenarios["delayed"]
        if r["reserve_risk"]
    ]
    return {
        "policy": x.policy,
        "source": x.authority_source,
        "observed_at": x.observed_at.isoformat(),
        "capacity_mcm": x.capacity * f,
        "dead_mcm": x.dead * f,
        "usable_mcm": max(0, (x.storage - x.dead - x.reserve) * f),
        "gross_mcm": x.storage * f,
        "live_mcm": (x.storage - x.dead) * f,
        "previous_release_mcm": x.measured_previous_release * f,
        "effective": str(x.effective),
        "project": x.project,
        "unit": "MCM",
        "reserve": x.reserve * f,
        "scenarios": scenarios,
        "pani_kapat": cuts,
        "alternative": "Prioritize permitted reuse and leak repair",
        "range_mcm": [
            min(a[-1]["closing"] for a in scenarios.values()),
            max(a[-1]["closing"] for a in scenarios.values()),
        ],
    }


def logistics(x, p):
    routes = sorted(
        (t, k)
        for k, t in x.routes_min.items()
        if k not in x.restricted and t + x.queue_min <= x.service_window_min
    )
    zones = sorted(
        {r["zone"] for r in p["candidates"] if r["loss_lps"]} | x.zones.keys(),
        key=lambda z: (
            not any(r["hospital"] and r["zone"] == z for r in p["candidates"]),
            z,
        ),
    ) or [x.area]
    trucks = x.tankers
    out = []
    for zone in zones:
        record = x.zones.get(zone)
        demand = record.domestic_m3 + record.other_m3 if record else x.daily_m3
        stored = record.stored_m3 if record else x.tank_m3
        gap = max(0, demand - stored)
        trips = []
        while gap and trucks and routes and x.truck_m3:
            t, k = routes[0]
            load = min(gap, x.truck_m3)
            trips.append(
                {
                    "truck": trucks,
                    "route": k,
                    "arrival_min": t + x.queue_min,
                    "load_m3": load,
                }
            )
            trucks -= 1
            gap -= load
        out.append(
            {
                "zone": zone,
                "daily_m3": demand,
                "stored_m3": stored,
                "above_baseline_m3": max(
                    0, demand - (record.baseline_m3 if record else x.baseline_m3)
                ),
                "trips": trips,
                "unserved_m3": gap,
                "notice": f"{zone}: possible interruption over next 24 hours, subject to inspection",
            }
        )
    return {"zones": out, "unserved_m3": sum(r["unserved_m3"] for r in out)}


def roads(x, p):
    affected = {s["road"] for s in p["candidates"] if s["loss_lps"]}
    routes = [
        k
        for k in x.routes_min
        if k not in x.restricted and k not in affected and x.emergency_access
    ]
    standby = {}
    if p["loss_lps"]:
        for service in ("hospital", "ambulance", "police"):
            unit = min(
                (u for u in x.units if u.service == service and u.available),
                key=lambda u: u.travel_min,
                default=None,
            )
            standby[service] = unit.model_dump() if unit else None
    return {
        "roads": [s["road"] for s in p["candidates"] if s["loss_lps"]],
        "diversion": min(routes, key=x.routes_min.get) if routes else None,
        "delay_minutes": [x.congestion * 0.3, x.off_peak * 0.3],
        "request": "Traffic review required before closure",
        "traffic_during_pct": x.traffic_during_pct,
        "emergency": {
            "status": "Simulated review only",
            "standby": standby,
            "dispatched": False,
        },
    }


def compare(x, a):
    p = a["aquapulse"]
    b = a["jalsankalp"]
    reasons = []
    if p["warning"] or "warning" in b:
        reasons.append("Verify readings")
    if a["distribution"]["unserved_m3"]:
        reasons.append("Arrange essential supply")
    if any(
        m["essential_gap"] > 1e-9
        or m["reserve_shortfall"] > 1e-9
        or m["unmet_commitment"] > 1e-9
        or m["unmet_losses"] > 1e-9
        for m in b.get("scenarios", {}).get("delayed", [])
    ):
        reasons.append("Escalate reserve or service deficit")
    if p["loss_lps"] and (
        not x.crew_available
        or not a["traffic"]["diversion"]
        or any(not r["isolation_candidates"] and r["loss_lps"] for r in p["candidates"])
    ):
        reasons.append("Unsafe isolation or access")
    options = []
    for i, h in enumerate([1, 6]):
        delay = a["traffic"]["delay_minutes"][i] if p["loss_lps"] else 0
        loss = p["loss_lps"] * 3.6 * h
        options.append(
            {
                "window": ["now", "off peak"][i],
                "delay_min": delay,
                "loss_m3": loss,
                "score": delay + loss * 0.1,
                "feasible": not reasons
                and not (i and p["candidates"][0]["severity"] == "high"),
            }
        )
    choice = min(
        (o for o in options if o["feasible"]), key=lambda o: o["score"], default=None
    )
    actions = []
    if reasons:
        actions.append(
            "Refer to officer before any intervention. " + ", ".join(reasons)
        )
    if p["loss_lps"]:
        for r in p["candidates"]:
            if r["loss_lps"]:
                actions.append(
                    f"Request field inspection of {r['segment']} in {r['zone']} and confirm the leak before isolation. Recheck pressure and flow after repair."
                )
        if a["traffic"]["diversion"]:
            actions.append(
                f"Request traffic review of diversion via {a['traffic']['diversion']}. Preserve emergency access."
            )
        if a["correlate"]["reports"]:
            actions.append(
                f"Cross-check {a['correlate']['reports']} area reports with field findings."
            )
    for z in a["distribution"]["zones"]:
        if z["trips"]:
            actions.append(
                f"Review {len(z['trips'])} tanker trips for {z['zone']}. Protect essential facilities first."
            )
    if b.get("pani_kapat"):
        actions.append(
            f"Review phased Pani Kapat from month {b['pani_kapat'][0]['month']} under {x.policy}. Protect domestic minimum and reserve."
        )
    if a["reuse"]["industrial_mcm"]:
        actions.append(
            f"Consider up to {a['reuse']['industrial_mcm']:.3f} MCM per month for permitted industrial reuse."
        )
    return {
        "actions": actions,
        "options": options,
        "reasons": reasons,
        "recommendation": (
            "inspect " + choice["window"]
            if p["loss_lps"]
            else "review conservation"
            if b.get("pani_kapat")
            else "monitor"
        )
        if choice
        else "escalate",
        "approval_allowed": bool(choice),
    }
