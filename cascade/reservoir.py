"""Advisory daily reservoir projections. No plant interfaces."""

import math
import os
from datetime import date, datetime, timedelta, timezone
from statistics import mean
from typing import Annotated

import httpx
from pydantic import AwareDatetime, Field, model_validator

from .planning import Record

IST = timezone(timedelta(hours=5, minutes=30))
Volume = Annotated[float, Field(ge=0, le=100000, allow_inf_nan=False)]
Positive = Annotated[float, Field(gt=0, le=100000, allow_inf_nan=False)]


class Weather(Record):
    temperature_c: float = Field(ge=-40, le=60)
    humidity_pct: float = Field(ge=0, le=100)
    wind_kmh: float = Field(ge=0, le=400)
    rain_mm: Volume


class History(Weather):
    day: date
    inflow: Volume
    demand: Volume
    consumption: Volume


class Reading(Record):
    observed_at: AwareDatetime
    storage: Volume
    level_m: float = Field(ge=-500, le=9000)
    inflow: Volume
    outflow: Volume
    demand: Volume
    consumption: Volume
    leakage: Volume
    other_losses: Volume


class Report(Reading):
    dam: str = Field(pattern=r"^[A-Za-z0-9 ._-]{2,70}$")
    source: str = Field(min_length=3, max_length=160)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    capacity: Positive
    area_km2: Positive
    dead: Volume
    reserve: Volume
    essential: Volume
    fixed_release: Volume
    max_outflow: Positive
    evaporation_factor: Positive
    history: list[History] = Field(min_length=7, max_length=730)

    @model_validator(mode="after")
    def check(self):
        days = [h.day for h in self.history]
        if len(set(days)) != len(days) or any(
            d >= self.observed_at.astimezone(IST).date() for d in days
        ):
            raise ValueError("History must contain distinct days before the reading.")
        if self.storage > self.capacity or self.dead + self.reserve > self.capacity:
            raise ValueError(
                "Storage and the combined protected volumes must fit within capacity."
            )
        if (
            self.essential + self.fixed_release + self.leakage + self.other_losses
            > self.max_outflow
        ):
            raise ValueError(
                "The daily limit cannot cover minimum supply, commitments and losses."
            )
        return self


def demo():
    now = datetime.now(IST)
    return Report(
        dam="Training reservoir",
        source="Synthetic exercise",
        latitude=18.44,
        longitude=73.77,
        observed_at=now,
        storage=32,
        capacity=100,
        area_km2=10,
        level_m=42,
        dead=5,
        reserve=10,
        essential=0.25,
        fixed_release=0.05,
        max_outflow=1,
        inflow=0.32,
        outflow=0.61,
        demand=0.55,
        consumption=0.52,
        leakage=0.03,
        other_losses=0.01,
        evaporation_factor=0.35,
        history=[
            History(
                day=now.date() - timedelta(days=n),
                inflow=0.3,
                demand=0.54 + n % 3 * 0.01,
                consumption=0.51,
                temperature_c=27,
                humidity_pct=65,
                wind_kmh=10,
                rain_mm=2,
            )
            for n in range(1, 16)
        ],
    )


def google_weather(r):
    key = os.getenv("GOOGLE_WEATHER_API_KEY")
    if not key:
        return {}, "Weather API key unavailable"
    try:
        res = httpx.get(
            "https://weather.googleapis.com/v1/forecast/days:lookup",
            headers={"X-Goog-Api-Key": key},
            params={
                "location.latitude": r.latitude,
                "location.longitude": r.longitude,
                "days": 10,
                "pageSize": 10,
                "unitsSystem": "METRIC",
            },
            timeout=12,
        )
        res.raise_for_status()
        result = {}
        for item in res.json()["forecastDays"]:
            try:
                periods = [item["daytimeForecast"], item["nighttimeForecast"]]
                temps = [item["maxTemperature"], item["minTemperature"]]
                if any(t["unit"] != "CELSIUS" for t in temps) or any(
                    p["wind"]["speed"]["unit"] != "KILOMETERS_PER_HOUR"
                    or p["precipitation"]["qpf"]["unit"] != "MILLIMETERS"
                    for p in periods
                ):
                    continue
                result[date(**item["displayDate"])] = Weather(
                    temperature_c=mean(t["degrees"] for t in temps),
                    humidity_pct=mean(p["relativeHumidity"] for p in periods),
                    wind_kmh=mean(p["wind"]["speed"]["value"] for p in periods),
                    rain_mm=sum(p["precipitation"]["qpf"]["quantity"] for p in periods),
                )
            except (TypeError, ValueError, KeyError):
                continue
        return result, None if result else "No complete Google Weather days"
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return {}, "Google Weather request failed"


def project(r, weather, conservation):
    rows = []
    stored = r.storage
    floor = r.dead + r.reserve
    losses = r.leakage + r.other_losses
    for n in range(15):
        day = r.observed_at.astimezone(IST).date() + timedelta(days=n)
        seasonal = [h for h in r.history if h.day.month == day.month] or r.history
        weekday = [h for h in seasonal if h.day.weekday() == day.weekday()] or seasonal
        w = weather.get(day) or Weather(
            **{k: mean(getattr(h, k) for h in seasonal) for k in Weather.model_fields}
        )
        # Illustrative bulk vapour deficit model. Coefficient supplied by operator.
        t = w.temperature_c
        deficit = (
            0.6108 * math.exp(17.27 * t / (t + 237.3)) * (1 - w.humidity_pct / 100)
        )
        evap = (
            r.evaporation_factor * deficit * (1 + w.wind_kmh / 3.6) * r.area_km2 * 0.001
        )
        rainfall = w.rain_mm * r.area_km2 * 0.001
        inflow = (r.inflow + mean(h.inflow for h in seasonal)) / 2
        demand = max(r.essential, (r.demand + mean(h.demand for h in weekday)) / 2)
        expected = (r.consumption + mean(h.consumption for h in weekday)) / 2
        target = max(r.essential, demand * (1 - conservation))
        before = stored + inflow + rainfall
        evap = min(before, evap)
        available = max(0, before - evap - floor)
        release = min(available, r.max_outflow, target + losses + r.fixed_release)
        delivered = max(0, release - losses - r.fixed_release)
        end = before - evap - release
        spill = max(0, end - r.capacity)
        shortage = max(0, target - delivered)
        critical = (
            spill > 1e-8
            or end < floor - 1e-8
            or delivered < r.essential - 1e-8
            or release < r.fixed_release + losses - 1e-8
        )
        rows.append(
            {
                "day": str(day),
                "weather": w.model_dump(include=set(Weather.model_fields)),
                "source": "Google Weather" if day in weather else "Historical mean",
                "samples": len(seasonal),
                "opening": stored,
                "inflow": inflow,
                "rain": rainfall,
                "evaporation": evap,
                "demand": demand,
                "expected_consumption": expected,
                "target": target,
                "outflow": release,
                "delivered": delivered,
                "shortage": shortage,
                "overflow": spill,
                "closing": min(end, r.capacity),
                "usable": max(0, min(end, r.capacity) - floor),
                "risk": "Critical"
                if critical
                else "Shortage"
                if shortage > 1e-8
                else "Within limits",
            }
        )
        stored = min(end, r.capacity)
    return rows


def alternatives(r, weather):
    options = []
    for pct in (0, 5, 10, 15, 20):
        rows = project(r, weather, pct / 100)
        options.append(
            {
                "reduction": pct,
                "critical": sum(d["risk"] == "Critical" for d in rows),
                "gap": sum(d["shortage"] for d in rows),
                "closing": rows[-1]["closing"],
                "rows": rows,
            }
        )
    return sorted(
        options, key=lambda a: (a["critical"], round(a["gap"], 7), a["reduction"])
    )
