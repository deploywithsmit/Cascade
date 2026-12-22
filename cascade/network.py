"""Steady-state fixed-demand screening. No equipment control."""

from typing import Annotated

import networkx as nx
from pydantic import Field, model_validator

from .planning import Record

Positive = Annotated[float, Field(gt=0, le=1e6)]
Point = tuple[
    Annotated[float, Field(ge=-180, le=180)], Annotated[float, Field(ge=-90, le=90)]
]


class Pipe(Record):
    length_m: Positive
    diameter_mm: Positive
    roughness_c: float = Field(gt=0, le=200)
    rise_m: float = Field(ge=-10000, le=10000)
    demand_lps: float = Field(ge=0, le=1e6)
    max_bar: Positive
    alternative_supply_lps: float = Field(default=0, ge=0)
    alternative_bar: Positive | None = None

    @model_validator(mode="after")
    def dimensions(self):
        if min(self.length_m, self.diameter_mm, self.roughness_c) < 0.01:
            raise ValueError("Invalid pipe dimensions")
        return self


def hydraulic_check(x, rows):
    """Rebuild the remaining supply network after all proposed closures."""
    leaks = {r["sensor"] for r in rows if r["loss_lps"]}
    closed = {v for s in x.segments if s.sensor in leaks for v in s.valves}
    graph = nx.DiGraph()
    graph.add_node(x.supply_node)
    affected = []
    reasons = []
    for s in x.segments:
        graph.add_nodes_from([s.upstream, s.downstream])
        if closed.intersection(s.valves):
            affected.append(s.sensor)
        else:
            graph.add_edge(s.upstream, s.downstream)
    original = nx.DiGraph((s.upstream, s.downstream) for s in x.segments)
    if (
        x.supply_node not in original
        or not nx.is_arborescence(original)
        or original.in_degree(x.supply_node)
    ):
        reasons.append("Unsupported topology")
    reachable = nx.descendants(graph, x.supply_node) | {x.supply_node}
    disconnected = [s for s in x.segments if s.downstream not in reachable]
    for s in disconnected:
        p = s.pipe
        if (
            not p
            or not p.alternative_bar
            or not s.minimum_bar <= p.alternative_bar <= p.max_bar
            or p.alternative_supply_lps < p.demand_lps
        ):
            reasons.append("No verified backup for " + s.zone)
    if (
        not all(s.pipe for s in x.segments)
        or len({s.downstream for s in x.segments}) != len(x.segments)
        or x.supply_node in {s.downstream for s in x.segments}
        or not x.supply_bar
        or not nx.is_directed_acyclic_graph(graph)
    ):
        reasons.append("Require a complete radial network and source pressure")
    results = {}
    margin = x.max_reduction_bar
    if not reasons:
        by_node = {s.downstream: s for s in x.segments}
        pressures = {x.supply_node: x.supply_bar}
        for n in nx.topological_sort(graph):
            if n not in reachable or n == x.supply_node:
                continue
            s = by_node[n]
            p = s.pipe
            flow = sum(
                by_node[k].pipe.demand_lps
                for k in sorted(nx.descendants(graph, n) | {n})
            )
            friction = (
                10.67
                * p.length_m
                * (flow / 1000) ** 1.852
                / (p.roughness_c**1.852 * (p.diameter_mm / 1000) ** 4.87)
            )
            pressure = pressures[s.upstream] - (friction + p.rise_m) * 0.0980665
            pressures[n] = pressure
            results[n] = {"flow_lps": flow, "head_loss_m": friction, "bar": pressure}
            margin = min(margin, pressure - s.minimum_bar)
            if not s.minimum_bar <= pressure <= p.max_bar:
                reasons.append("Pressure outside bounds at " + n)
    return {
        "method": "Hazen-Williams, radial, steady flow",
        "closed_valves": sorted(closed),
        "isolated": affected,
        "backup_zones": [s.zone for s in disconnected],
        "nodes": results,
        "blocked": reasons,
        "reduction_limit_bar": max(0, margin) if results and not reasons else 0,
        "tradeoff": "Lower source pressure reduces service head. Verify demand and transients before any change.",
    }
