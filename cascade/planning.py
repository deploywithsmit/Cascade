"""Single-area service snapshots and a small, inspectable scheduling model."""

from itertools import product
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Area = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Percent = Annotated[int, Field(ge=0, le=100)]
Window = Literal["now", "next_off_peak"]
Domain = Literal["traffic", "water", "civic-complaints"]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Traffic(Record):
    congestion_pct: Percent
    off_peak_pct: Percent


class Water(Record):
    leak: Literal["none", "minor", "major"]
    affected_households: int = Field(ge=0, le=10_000_000)


class Cluster(Record):
    category: str = Field(min_length=1, max_length=80)
    reports: int = Field(ge=1, le=1_000_000)


class PlanRequest(Record):
    area: Area
    objective: str = Field(min_length=1, max_length=2000)
    traffic: Traffic
    water: Water
    clusters: list[Cluster] = Field(max_length=100)
    traffic_support: bool = False
    cascade_risk: bool = Field(default=False, strict=True)

    @property
    def traffic_only(self) -> bool:
        return bool(self.clusters) and all(
            c.category.casefold() == "traffic" for c in self.clusters
        ) and self.water.leak == "none" and self.water.affected_households == 0


class Proposal(Record):
    action: str
    window: Window
    reason: str = Field(min_length=1, max_length=1000)
    cascade_risk: bool = Field(strict=True)


class Schedule(Record):
    traffic: Window
    water: Window
    civic: Window


class Impact(Record):
    schedule: Schedule
    harm_score: int
    conflicts: list[str]
    penalties: dict[str, int]


class Comparison(Record):
    proposed: Impact
    recommended: Impact
    schedules_checked: int


def allowed_actions(request: PlanRequest, agent: Domain) -> tuple[str, ...]:
    # A known major leak cannot be ignored or deferred by the model.
    if agent == "water":
        return {
            "none": ("monitor", "inspect"),
            "minor": ("inspect", "repair"),
            "major": ("repair",),
        }[request.water.leak]
    if agent == "traffic":
        return ("monitor", "reroute")
    return ("notify", "field_visit") if request.clusters else ("monitor",)


def proposed_schedule(proposals: dict[Domain, Proposal]) -> Schedule:
    return Schedule(
        traffic=proposals["traffic"].window,
        water=proposals["water"].window if "water" in proposals else "now",
        civic=proposals["civic-complaints"].window,
    )


def assess(
    request: PlanRequest, proposals: dict[Domain, Proposal], schedule: Schedule
) -> Impact:
    """Score disruptions and delay in illustrative points, not money or probabilities."""
    penalties = {}
    conflicts = []
    repair = "water" in proposals and proposals["water"].action == "repair"
    visit = proposals["civic-complaints"].action == "field_visit"
    reroute = proposals["traffic"].action == "reroute"
    traffic = request.traffic
    reports = sum(c.reports for c in request.clusters)

    if repair:
        congestion = (
            traffic.congestion_pct if schedule.water == "now" else traffic.off_peak_pct
        )
        diverted = reroute and schedule.traffic == schedule.water
        if congestion:
            penalties["road closure"] = (
                (congestion + 1) // 2 if diverted else congestion
            )
        if congestion >= 60 and not diverted:
            conflicts.append(
                "The repair closes a busy road without a matching diversion."
            )
        if visit and schedule.water == schedule.civic:
            conflicts.append("The closure blocks access for the complaint crew.")
            # A blocked visit cannot resolve any complaints. Even the largest
            # delay penalty (60) should favor a visit in an accessible window.
            penalties["blocked crew"] = 70
        if reroute and not diverted:
            conflicts.append("The diversion misses the repair window.")
            penalties["mistimed diversion"] = 35

    if "water" in proposals and schedule.water != "now" and proposals["water"].action != "monitor":
        penalties["water delay"] = 5 + min(50, request.water.affected_households // 10)
    if schedule.traffic != "now" and reroute:
        penalties["traffic delay"] = traffic.congestion_pct // 5
    if schedule.civic != "now" and reports:
        penalties["complaint delay"] = min(60, 2 * reports)

    return Impact(
        schedule=schedule,
        harm_score=sum(penalties.values()),
        conflicts=conflicts,
        penalties=penalties,
    )


def risk_reasons(request: PlanRequest, proposals: dict[Domain, Proposal]) -> list[str]:
    reasons = []
    if request.cascade_risk:
        reasons.append("Flagged by the caller.")
    if request.water.leak == "major":
        reasons.append("A major leak requires immediate repair.")
    reasons.extend(
        f"Flagged by {agent}." for agent, p in proposals.items() if p.cascade_risk
    )
    reasons.extend(assess(request, proposals, proposed_schedule(proposals)).conflicts)
    return reasons


def simulate_impact(
    request: PlanRequest, proposals: dict[Domain, Proposal]
) -> Comparison:
    original = proposed_schedule(proposals)
    windows = ("now", "next_off_peak")
    water_windows = ("now",) if request.traffic_only or request.water.leak == "major" else windows
    options = [
        assess(request, proposals, Schedule(traffic=t, water=w, civic=c))
        for t, w, c in product(windows, water_windows, windows)
    ]

    def rank(impact: Impact):
        changes = sum(getattr(original, k) != v for k, v in impact.schedule)
        return impact.harm_score, len(impact.conflicts), changes

    return Comparison(
        proposed=assess(request, proposals, original),
        recommended=min(options, key=rank),
        schedules_checked=len(options),
    )


class Step(Record):
    agent: Domain
    action: str
    window: Window


class Plan(Record):
    area: Area
    cascade_risk: bool
    risk_reasons: list[str]
    proposals: dict[Domain, Proposal]
    combined_plan: list[Step]
    impact: Comparison
    explanation: str
