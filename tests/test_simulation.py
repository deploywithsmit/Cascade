import networkx as nx
import pytest
from fastapi.testclient import TestClient

from cascade.main import create_app
from cascade.simulation import GRAPH, estimate_damage, find_best_window, simulate_impact


def test_graph_and_feedback():
    assert isinstance(GRAPH, nx.DiGraph)
    assert 15 <= len(GRAPH) <= 20
    assert all(
        0 < e["weight"] <= 1 and e["description"] for _, _, e in GRAPH.edges(data=True)
    )
    for action in GRAPH:
        result = simulate_impact(action, "Ward 1", "12:30")
        assert {e.node for e in result.effects} == nx.descendants(GRAPH, action)
        assert len(result.effects) == len(nx.descendants(GRAPH, action))
        assert result.total_severity == pytest.approx(
            sum(e.severity for e in result.effects)
        )
        for effect in result.effects:
            assert 0 < effect.severity <= 100
            assert nx.is_simple_path(GRAPH, effect.path)
            assert effect.path[0] == action and effect.path[-1] == effect.node
            assert effect.explanation


def test_strongest_path_and_exposure():
    peak = simulate_impact("pipe_repair", "MG Road", "09:15")
    effects = {e.node: e for e in peak.effects}
    assert effects["traffic_congestion"].severity == 76.5
    assert effects["response_delay"].path == [
        "pipe_repair",
        "road_closure",
        "traffic_congestion",
        "access_delay",
        "response_delay",
    ]
    assert "Excavation" in effects["response_delay"].explanation
    assert effects["response_delay"].severity == 48.96
    assert (
        simulate_impact("road_closure", "Residential", "09:15").total_severity
        < simulate_impact("road_closure", "MG Road", "09:15").total_severity
    )


def test_minimum():
    search = find_best_window("repair", "MG Road")
    expected = [simulate_impact("repair", "MG Road", f"{h:02d}:00") for h in range(24)]
    assert [(w.time, w.total_severity) for w in search.windows] == [
        (r.time, r.total_severity) for r in expected
    ]
    assert search.best_window == min(expected, key=lambda r: r.total_severity)
    assert search.best_window.total_severity < expected[9].total_severity


def test_cost():
    assert estimate_damage(0) == 0
    assert estimate_damage(1.01) == 253
    with pytest.raises(ValueError):
        estimate_damage(-1)


def test_simulation_api(tmp_path, monkeypatch):
    for key in ("GEMINI_API_KEY", "GOOGLE_API_KEY"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.chdir(tmp_path)
    with TestClient(create_app(db_path=tmp_path / "test.db")) as client:
        graph = client.get("/graph").json()
        assert len(graph["nodes"]) == len(GRAPH)
        assert len(graph["edges"]) == len(GRAPH.edges)
        scenario = {"action": "pipe_repair", "area": "MG Road"}
        peak = client.post(
            "/simulate-impact", json={**scenario, "time": "09:00"}
        ).json()
        best = client.post("/best-window", json=scenario).json()["best_window"]
        comparison = {
            "severity": peak["total_severity"],
            "remaining_severity": best["total_severity"],
            "spent_rs": 20,
        }
        result = client.post("/damage-estimate", json=comparison).json()
        assert (
            result["prevented_rs"]
            == peak["estimated_damage_rs"] - best["estimated_damage_rs"]
            > 0
        )
        assert result["net_savings_rs"] == result["prevented_rs"] - 20
        worse = client.post(
            "/damage-estimate", json={**comparison, "severity": 0}
        ).json()
        assert worse["prevented_rs"] == 0
        assert worse["net_savings_rs"] == -best["estimated_damage_rs"] - 20
        for invalid in ({"time": "24:15"}, {"area": " "}, {"action": "missing"}):
            assert (
                client.post(
                    "/simulate-impact", json={**scenario, "time": "12:00", **invalid}
                ).status_code
                == 422
            )
        assert (
            client.post(
                "/damage-estimate", json={**comparison, "spent_rs": -1}
            ).status_code
            == 422
        )
