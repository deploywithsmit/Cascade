"""Illustrative single-action model. All times are local wall-clock times."""

from decimal import ROUND_HALF_UP, Decimal
from math import exp, log
from typing import Annotated

import networkx as nx
from pydantic import Field, validate_call

from .planning import Area, Record

ClockTime = Annotated[str, Field(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")]
RUPEES_PER_POINT = 250

# Medium-load defaults for unlisted areas. Factors never amplify a path.
# Each profile gives relative road use and household demand.
PROFILES = {"mg road": (1.0, 0.75), "residential": (0.65, 1.0)}
DEFAULT_PROFILE = (0.85, 0.85)


def build_graph() -> nx.DiGraph:
    graph = nx.DiGraph()
    domains = {
        "traffic": (
            "road_closure",
            "traffic_congestion",
            "reroute",
            "bus_delays",
            "access_delay",
            "emergency_delay",
        ),
        "water": (
            "pipe_repair",
            "water_shutdown",
            "low_pressure",
            "water_leak",
            "waterlogging",
            "repair_delay",
            "supply_delay",
        ),
        "civic-complaints": (
            "civic_complaints",
            "complaint_backlog",
            "field_visit",
            "response_delay",
            "repeat_reports",
            "noise_complaints",
        ),
    }
    for domain, nodes in domains.items():
        graph.add_nodes_from(nodes, domain=domain)

    edges = [
        ("pipe_repair", "road_closure", 0.85, "Excavation can close a lane."),
        (
            "pipe_repair",
            "water_shutdown",
            0.8,
            "Crews may isolate the pipe during repairs.",
        ),
        (
            "pipe_repair",
            "noise_complaints",
            0.65,
            "Drilling noise can disturb nearby residents.",
        ),
        (
            "water_shutdown",
            "low_pressure",
            0.9,
            "Isolating a main reduces pressure nearby.",
        ),
        (
            "water_leak",
            "low_pressure",
            0.6,
            "Escaping water reduces pressure in the main.",
        ),
        ("water_leak", "waterlogging", 0.85, "Leaking water can pool in the street."),
        (
            "waterlogging",
            "road_closure",
            0.65,
            "Standing water can make a road impassable.",
        ),
        ("waterlogging", "civic_complaints", 0.7, "Residents report flooded streets."),
        ("low_pressure", "civic_complaints", 0.75, "Households report weak taps."),
        (
            "road_closure",
            "traffic_congestion",
            0.9,
            "Fewer open lanes cause traffic to queue.",
        ),
        (
            "reroute",
            "traffic_congestion",
            0.45,
            "Diverted vehicles add traffic to side streets.",
        ),
        ("traffic_congestion", "bus_delays", 0.75, "Buses lose time in queues."),
        ("traffic_congestion", "access_delay", 0.8, "Heavy traffic slows field crews."),
        (
            "traffic_congestion",
            "emergency_delay",
            0.55,
            "Emergency vehicles take longer to get through.",
        ),
        ("bus_delays", "civic_complaints", 0.45, "Passengers report late buses."),
        ("access_delay", "repair_delay", 0.7, "Late arrivals push back pipe repairs."),
        (
            "repair_delay",
            "supply_delay",
            0.85,
            "Water service takes longer to restore.",
        ),
        (
            "supply_delay",
            "civic_complaints",
            0.8,
            "Residents report prolonged outages.",
        ),
        (
            "access_delay",
            "response_delay",
            0.8,
            "Complaint crews reach residents later.",
        ),
        (
            "noise_complaints",
            "complaint_backlog",
            0.6,
            "Noise reports add to the service queue.",
        ),
        (
            "civic_complaints",
            "complaint_backlog",
            0.8,
            "Incoming complaints can exceed staff capacity.",
        ),
        (
            "complaint_backlog",
            "response_delay",
            0.75,
            "A longer queue slows responses.",
        ),
        (
            "response_delay",
            "repeat_reports",
            0.65,
            "Residents follow up on unresolved issues.",
        ),
        (
            "repeat_reports",
            "complaint_backlog",
            0.5,
            "Follow-ups take staff time to review.",
        ),
        (
            "civic_complaints",
            "field_visit",
            0.5,
            "Reports may require an on-site inspection.",
        ),
        (
            "field_visit",
            "road_closure",
            0.25,
            "Inspectors may cordon off part of the road.",
        ),
    ]
    for source, target, weight, description in edges:
        graph.add_edge(source, target, weight=weight, description=description)
    return graph


GRAPH = nx.freeze(build_graph())


class Effect(Record):
    node: str
    severity: float
    path: list[str]
    explanation: str


class Simulation(Record):
    action: str
    area: str
    time: ClockTime
    effects: list[Effect]
    total_severity: float
    estimated_damage_rs: int


class WindowScore(Record):
    time: ClockTime
    total_severity: float


class WindowSearch(Record):
    best_window: Simulation
    windows: list[WindowScore]


@validate_call
def estimate_damage(
    severity: Annotated[float, Field(ge=0, allow_inf_nan=False)],
) -> int:
    """Convert points to estimated whole rupees, rounding halves up."""
    return int(
        (Decimal(str(severity)) * RUPEES_PER_POINT).to_integral_value(
            rounding=ROUND_HALF_UP
        )
    )


def _exposure(area: str, hour: int) -> dict[str, float]:
    roads, homes = PROFILES.get(area.casefold(), DEFAULT_PROFILE)
    night = hour >= 22 or hour < 6
    rush = 8 <= hour < 11 or 17 <= hour < 20
    high_use = 6 <= hour < 10 or 18 <= hour < 21
    return {
        "traffic_congestion": roads * (1 if rush else 0.25 if night else 0.6),
        "low_pressure": homes * (1 if high_use else 0.3 if night else 0.65),
        "noise_complaints": homes * (1 if night else 0.35),
    }


@validate_call
def simulate_impact(action: str, area: Area, time: ClockTime) -> Simulation:
    """Report the strongest causal path to each downstream node once."""
    if action == "repair":
        action = "pipe_repair"
    if action not in GRAPH:
        raise ValueError(f"Unknown action: {action}. See /graph for node IDs.")
    exposure = _exposure(area, int(time[:2]))

    # Minimizing sums of negative logs maximizes products of attenuating
    # factors. Feedback loops cannot inflate a score or revisit the source.
    def distance(source, target, edge):
        return -log(edge["weight"] * exposure.get(target, 1))

    distances, paths = nx.single_source_dijkstra(GRAPH, action, weight=distance)
    effects = []
    for node, path in paths.items():
        if node == action:
            continue
        effects.append(
            Effect(
                node=node,
                path=path,
                severity=round(100 * exp(-distances[node]), 2),
                explanation=" ".join(
                    GRAPH[u][v]["description"] for u, v in nx.utils.pairwise(path)
                ),
            )
        )
    effects.sort(key=lambda effect: (-effect.severity, effect.node))
    total = round(sum(effect.severity for effect in effects), 2)
    return Simulation(
        action=action,
        area=area,
        time=time,
        effects=effects,
        total_severity=total,
        estimated_damage_rs=estimate_damage(total),
    )


def find_best_window(action: str, area: Area) -> WindowSearch:
    """Compare all 24 hourly starts, keeping the earliest in a tie."""
    results = [simulate_impact(action, area, f"{hour:02d}:00") for hour in range(24)]
    return WindowSearch(
        best_window=min(results, key=lambda result: result.total_severity),
        windows=[
            WindowScore(time=r.time, total_severity=r.total_severity) for r in results
        ],
    )
