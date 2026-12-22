"""Build a single-area planning snapshot from live civic data and operator readings."""

import os

import httpx
from fastapi import HTTPException
from pydantic import Field

from .planning import PlanRequest, Record, Traffic, Water


class ClusterPlan(Record):
    cluster_id: int = Field(gt=0)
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
        return PlanRequest(
            **request.model_dump(exclude={"cluster_id"}),
            area=data["area"],
            clusters=data["clusters"],
        )
    except (httpx.HTTPError, KeyError, ValueError, TypeError) as exc:
        raise HTTPException(502, "Civic snapshot unavailable.") from exc
