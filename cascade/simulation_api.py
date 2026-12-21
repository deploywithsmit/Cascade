"""Offline simulation routes for the Cascade application."""

from fastapi import APIRouter
from pydantic import Field, field_validator

from .planning import Area, Record
from .simulation import (
    GRAPH,
    RUPEES_PER_POINT,
    ClockTime,
    Simulation,
    WindowSearch,
    estimate_damage,
    find_best_window,
    simulate_impact,
)

router = APIRouter(tags=["Simulation"])


class Scenario(Record):
    action: str
    area: Area

    @field_validator("action")
    @classmethod
    def known_action(cls, value: str) -> str:
        if value not in GRAPH and value != "repair":
            raise ValueError("Choose an action from /graph.")
        return value


class TimedScenario(Scenario):
    time: ClockTime


class DamageRequest(Record):
    severity: float = Field(ge=0, le=100 * (len(GRAPH) - 1), allow_inf_nan=False)
    remaining_severity: float = Field(
        ge=0, le=100 * (len(GRAPH) - 1), allow_inf_nan=False
    )
    spent_rs: int = Field(ge=0, strict=True)


@router.get("/graph")
def dependency_graph():
    """List available actions and the dependencies used for scoring."""
    return {
        "nodes": [{"id": node, **data} for node, data in GRAPH.nodes(data=True)],
        "edges": [
            {"source": u, "target": v, **data} for u, v, data in GRAPH.edges(data=True)
        ],
    }


@router.post("/simulate-impact")
def simulate(request: TimedScenario) -> Simulation:
    """Score a single action at local time HH:MM."""
    return simulate_impact(request.action, request.area, request.time)


@router.post("/best-window")
def best_window(request: Scenario) -> WindowSearch:
    """Compare hourly starts for a flexible action."""
    return find_best_window(request.action, request.area)


@router.post("/damage-estimate")
def damage(request: DamageRequest):
    """Compare baseline and remaining severity at an illustrative rate."""
    before = estimate_damage(request.severity)
    after = estimate_damage(request.remaining_severity)
    change = before - after
    return {
        "rupees_per_point": RUPEES_PER_POINT,
        "baseline_damage_rs": before,
        "remaining_damage_rs": after,
        "spent_rs": request.spent_rs,
        "prevented_rs": max(0, change),
        "additional_damage_rs": max(0, -change),
        "net_savings_rs": change - request.spent_rs,
    }
