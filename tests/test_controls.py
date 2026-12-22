import json
from datetime import timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from cascade.main import create_app
from cascade.operations import preview
from cascade.water import demo, inspect_pipe
from tests.test_water import Provider


@pytest.fixture
def service(tmp_path, monkeypatch):
    users = {
        role: {"role": role, "passcode": "test-account-" + role}
        for role in ("administrator", "auditor", "operator", "officer")
    }
    monkeypatch.setenv("CASCADE_ACCOUNTS", json.dumps(users))
    with TestClient(create_app(db_path=tmp_path / "test.db", client=Provider())) as c:
        assert (
            c.post(
                "/auth/gov-access", json={"passcode": "CASCADE-GOV-2026"}
            ).status_code
            == 401
        )
        headers = {
            role: {
                "Authorization": "Bearer "
                + c.post(
                    "/auth/gov-access", json={"passcode": data["passcode"]}
                ).json()["token"]
            }
            for role, data in users.items()
        }
        yield c, headers


def test_tree():
    x = demo("dam")
    h = inspect_pipe(x)["hydraulics"]
    assert h["nodes"]["B"]["flow_lps"] == 45
    assert h["nodes"]["C"]["bar"] < h["nodes"]["B"]["bar"] < 5
    assert h["reduction_limit_bar"] == 0.25
    x = demo("leak")
    assert inspect_pipe(x)["hydraulics"]["isolated"] == ["S1", "S2"]
    x.segments[0].pipe.alternative_supply_lps = 0
    assert not preview(x)["simulate_response"]["approval_allowed"]
    x.segments[1].valves = ["V4", "V5"]
    assert preview(x)["simulate_response"]["approval_allowed"]
    x.supply_bar = 2
    assert not preview(x)["simulate_response"]["approval_allowed"]
    x.segments[0].upstream = "C"
    assert "Unsupported topology" in inspect_pipe(x)["hydraulics"]["blocked"]


def test_readings(service):
    c, h = service
    x = demo("leak")
    item = {
        "id": str(uuid4()),
        "observed_at": x.observed_at.isoformat(),
        "project": "Pilot",
        "source": "test collector",
        "origin": "observed",
        "quality": "good",
        "pressure_unit": "bar",
        "flow_unit": "L/s",
        "threshold_bar": 1,
        "major_lps": 30,
        "window_min": 15,
        "segment": x.segments[1].model_dump(mode="json"),
    }
    path = "/water/readings"

    def send(*items, role="operator"):
        return c.post(path, json={"readings": items}, headers=h[role])

    assert send(item, role="auditor").status_code == 403
    assert send(item).json()["inserted"] == 1
    assert send(item).json()["duplicates"] == 1
    assert send({**item, "quality": "fault"}).status_code == 409
    assert send({**item, "flow_unit": "L/min"}).status_code == 422
    assert (
        send(
            {
                **item,
                "id": str(uuid4()),
                "observed_at": (x.observed_at - timedelta(hours=3)).isoformat(),
            }
        ).status_code
        == 200
    )
    params = {"project": "Pilot", "origin": "observed"}
    history = c.get(path, params=params, headers=h["auditor"]).json()
    assert history[0]["analysis"]["loss_m3"] == 252
    assert history[1]["stale"] and not history[1]["usable"]
    feature = c.get("/water/network", params=params, headers=h["officer"]).json()[
        "features"
    ]
    assert len(feature) == 1 and feature[0]["geometry"]["type"] == "LineString"
    assert not c.get(
        path, params={**params, "origin": "synthetic"}, headers=h["operator"]
    ).json()


@pytest.mark.parametrize("action", ["withdraw", "cancel", "expire"])
def test_lifecycle(service, action):
    c, h = service
    url = "/water/investigate/" + str(uuid4())
    x = demo("leak").model_dump(mode="json")
    assert c.post(url, json=x, headers=h["auditor"]).status_code == 403
    task = c.post(url, json=x, headers=h["operator"]).json()["id"]
    base = "/tasks/" + task

    def approve(role):
        return c.post(base + "/decision", json={"decision": "approve"}, headers=h[role])

    def change(role):
        return c.post(
            base + "/intervention",
            json={"action": action, "reason": "review data"},
            headers=h[role],
        )

    assert approve("operator").status_code == 403
    assert approve("auditor").status_code == 403
    if action == "withdraw":
        assert approve("officer").status_code == 200
        assert change("officer").status_code == 403
        assert change("administrator").status_code == 200
    elif action == "cancel":
        assert change("officer").status_code == 200
    else:
        with c.app.state.ledger.connect() as db:
            db.execute("UPDATE tasks SET finished_at=datetime('now','-2 hours')")
    assert approve("officer").status_code == 409
    audit = c.get("/audit", headers=h["auditor"]).json()
    assert any(
        row["action"] == ("expired" if action == "expire" else action) for row in audit
    )
    assert c.get(base).status_code == 401


def test_cancel_running(service):
    import threading
    from concurrent.futures import ThreadPoolExecutor

    c, h = service
    entered = threading.Event()
    release = threading.Event()

    class Slow(Provider):
        def generate_content(self, model, contents, config):
            entered.set()
            release.wait(8)
            return super().generate_content(model, contents, config)

    c.app.state.gemini = Slow()
    with ThreadPoolExecutor(1) as pool:
        future = pool.submit(
            c.post,
            "/water/investigate/" + str(uuid4()),
            json=demo("leak").model_dump(mode="json"),
            headers=h["operator"],
        )
        assert entered.wait(4)
        task = c.get("/water", headers=h["officer"]).json()["runs"][0]["task_id"]
        route = "/tasks/" + task
        assert (
            c.post(
                route + "/intervention",
                headers=h["officer"],
                json={"action": "cancel", "reason": "Updated observation"},
            ).status_code
            == 200
        )
        release.set()
        assert future.result().status_code == 409
        assert c.get(route, headers=h["auditor"]).json()["status"] == "cancelled"
