"""Build a single-area planning snapshot from live civic data and operator readings."""

import os

import httpx
from fastapi import HTTPException
from pydantic import Field

from .planning import PlanRequest, Record, Traffic, Water


class ClusterPlan(Record):
    cluster_id: int = Field(gt=0)
    traffic_support: bool = False
    traffic: Traffic
    water: Water
    objective: str = Field(
        default="Coordinate services for active complaints in this area.",
        min_length=1,
        max_length=2000,
    )
    cascade_risk: bool = Field(default=False, strict=True)


def snapshot(request: ClusterPlan) -> PlanRequest:
    base = os.getenv("CIVIC_URL", "http://127.0.0.1:8001").rstrip("/")
    try:
        response = httpx.get(f"{base}/clusters/{request.cluster_id}/active", timeout=8)
        if response.status_code in (404, 409):
            raise HTTPException(
                response.status_code, "Select an active complaint cluster."
            )
        response.raise_for_status()
        data = response.json()
        if data["clusters"] and all(
            c["category"].casefold() == "traffic" for c in data["clusters"]
        ):
            if request.water.leak != "none" or request.water.affected_households:
                raise HTTPException(422, "Traffic complaints cannot authorize water work. Report a leak separately.")
            incident = "Reported road accident" if data.get("accident_reported") else "Traffic complaint"
            return PlanRequest(
                **request.model_dump(exclude={"cluster_id", "objective", "traffic_support"}),
                area=data["area"], clusters=data["clusters"],
                objective=f"{incident}. Assess traffic immediately, preserve emergency access and coordinate civic verification.",
            )
        support = request.traffic_support and any(c["category"].lower() == "water" for c in data["clusters"])
        return PlanRequest(
            **request.model_dump(exclude={"cluster_id", "traffic_support", "objective"}),
            traffic_support=support,
            objective=("Water incident requiring traffic management and emergency access." if support else request.objective),
            area=data["area"],
            clusters=data["clusters"],
        )
    except (httpx.HTTPError, KeyError, ValueError, TypeError) as exc:
        raise HTTPException(502, "Civic snapshot unavailable.") from exc
