import json
import time
from datetime import timedelta
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from google.genai import types

from cascade import dam_cycle as dc
from cascade import reservoir as res
from cascade.main import create_app


class Model:
    @property
    def models(self):
        return self

    def generate_content(self, model, contents, config):
        if len(contents) == 1:
            area = json.loads(contents[0].parts[0].text)["area"]
            parts = [
                types.Part.from_function_call(name=t.name, args={"area": area})
                for t in config.tools[0].function_declarations
            ]
        else:
            parts = [
                types.Part.from_text(
                    text=json.dumps(
                        {
                            "reduction": 0,
                            "actions": {
                                "losses": "Recheck flow meters",
                                "demand": "Review household supply",
                                "reserve": "Monitor inflow daily",
                            },
                            "reason": "The base forecast meets all protected commitments.",
                        }
                    )
                )
            ]
        return types.GenerateContentResponse(
            candidates=[
                types.Candidate(content=types.Content(role="model", parts=parts))
            ]
        )


@pytest.fixture
def client(tmp_path, monkeypatch):
    for k in [
        "WATER_EMAIL",
        "OFFICER_EMAIL",
        "SMTP_USER",
        "SMTP_PASSWORD",
        "GEMINI_API_KEY",
    ]:
        monkeypatch.setenv(k, k + "@example.org")
    monkeypatch.setenv("DAM_FEED_URL", "")
    monkeypatch.setenv("GOV_PASSCODE", "test")
    monkeypatch.setenv("DAM_AUTOMATION", "0")
    monkeypatch.delenv("DAM_NAMES", raising=False)
    monkeypatch.setenv("DAM_NAME", "Training reservoir")
    monkeypatch.setattr(dc.smtplib, "SMTP_SSL", MagicMock())
    with TestClient(create_app(db_path=tmp_path / "cycle.db", client=Model())) as c:
        assert c.get("/reservoir").status_code == 401
        c.headers["Authorization"] = (
            "Bearer "
            + c.post("/auth/gov-access", json={"passcode": "test"}).json()["token"]
        )
        yield c


def test_balance():
    r = res.demo()
    weather = {r.history[0].day + timedelta(days=1): r.history[0]}
    options = res.alternatives(r, weather)
    for option in options:
        assert len(option["rows"]) == 15
        for i, x in enumerate(option["rows"]):
            assert x["source"] == ("Historical mean" if i else "Open-Meteo")
            assert x["opening"] + x["rain"] + x["inflow"] == pytest.approx(
                x["outflow"] + x["evaporation"] + x["overflow"] + x["closing"]
            )
            assert x["outflow"] <= r.max_outflow
    r.storage = r.capacity
    r.inflow = 20
    assert res.alternatives(r, {})[0]["critical"]
    r.storage = r.reserve + r.dead
    r.inflow = 0
    assert res.alternatives(r, {})[0]["critical"]


def test_training(client, monkeypatch):
    monkeypatch.setattr(dc, "open_meteo", lambda r: ({}, "Offline"))
    log = client.app.state.ledger
    key = client.post("/reservoir/demo").json()["id"]
    base = "/reservoir/" + key

    def decide(action, revision):
        return client.post(
            base + "/decision",
            json={
                "action": action,
                "note": "Officer test",
                "revision": revision,
                "minimum": 10,
            },
        )

    dc.analyse(client.app)
    assert decide("modify", 1).is_success
    dc.analyse(client.app)
    assert decide("approve", 1).status_code == 409
    assert decide("approve", 2).is_success
    assert decide("approve", 2).status_code == 409
    assert client.post(base + "/simulate").is_success
    cycle = client.get("/reservoir").json()["cycles"][0]
    assert cycle["state"] == "On hold"
    assert cycle["data"]["plan"]["reduction"] == 10
    with log.connect() as db:
        assert not db.execute(
            "SELECT 1 FROM dam_mail WHERE status!='Simulated'"
        ).fetchone()


def test_live_cycle(client, monkeypatch):
    monkeypatch.setenv("DAM_AUTOMATION", "1")
    log = client.app.state.ledger
    now = int(time.time())
    dc.schedule(log, now)
    dc.schedule(log, now + dc.DAY)
    dc.schedule(log, now + dc.DAY + 1)
    with log.connect() as db:
        row = db.execute("SELECT * FROM dam_cycles").fetchone()
        assert db.execute("SELECT count(*) FROM dam_mail").fetchone()[0] == 3
    dc.deliver(log)
    assert dc.smtplib.SMTP_SSL.return_value.__enter__.return_value.send_message.called
    r = res.demo()
    body = {
        "action": "report",
        "token": row["token"],
        "report": r.model_dump(mode="json"),
    }
    assert client.post("/reservoir/task", json=body).is_success
    assert client.post("/reservoir/task", json=body).status_code == 409
    monkeypatch.setattr(
        dc, "open_meteo", lambda r: ({r.observed_at.date(): r.history[0]}, None)
    )
    dc.analyse(client.app)
    cycle = client.get("/reservoir").json()["cycles"][0]
    assert cycle["state"] == "Review", cycle["data"].get("exception")
    assert row["token"] not in json.dumps(cycle)
    assert client.post(
        "/reservoir/" + row["id"] + "/decision",
        json={"action": "approve", "note": "Verified limits", "revision": 1},
    ).is_success
    dc.schedule(log, now + 15 * dc.DAY)
    assert len(client.get("/reservoir").json()["cycles"]) == 2


def test_open_meteo(monkeypatch):
    r = res.demo()
    day = r.observed_at.astimezone(res.IST).date()
    result = MagicMock()
    result.json.return_value = {
        "daily_units": {"temperature_2m_mean": "\u00b0C", "relative_humidity_2m_mean": "%",
                        "wind_speed_10m_mean": "km/h", "rain_sum": "mm"},
        "daily": {"time": [str(day), str(day + timedelta(days=1))],
                  "temperature_2m_mean": [26, None], "relative_humidity_2m_mean": [60, 70],
                  "wind_speed_10m_mean": [10, 11], "rain_sum": [6, 7]},
    }
    monkeypatch.setattr(res.httpx, "get", MagicMock(return_value=result))
    days, error = res.open_meteo(r)
    assert not error and list(days) == [day]
    assert days[day].temperature_c == 26 and days[day].rain_mm == 6
    result.json.return_value["daily_units"]["rain_sum"] = "inch"
    assert not res.open_meteo(r)[0]


def test_department_feed(client, monkeypatch):
    monkeypatch.setenv("DAM_AUTOMATION", "1")
    monkeypatch.setenv("DAM_FEED_URL", "https://example.org/input")
    log = client.app.state.ledger
    dc.schedule(log, int(time.time()))
    response = MagicMock(status_code=200)
    response.json.return_value = res.demo().model_dump(mode="json")
    monkeypatch.setattr(dc.httpx, "get", lambda *a, **kw: response)
    dc.collect(log)
    with log.connect() as db:
        row = db.execute("SELECT * FROM dam_cycles").fetchone()
        assert row["state"] == "Submitted"
        assert json.loads(row["data"])["pollAfter"] > time.time()
    monkeypatch.setattr(dc, "open_meteo", lambda r: ({}, "Weather unavailable"))
    dc.analyse(client.app)
    cycle = client.get("/reservoir").json()["cycles"][0]
    assert cycle["state"] == "On hold"
    assert (
        client.post(
            "/reservoir/" + cycle["id"] + "/decision",
            json={"revision": 1, "action": "approve", "note": "Review"},
        ).status_code
        == 409
    )


def test_pune_cycles_independent(client, monkeypatch):
    monkeypatch.delenv("DAM_NAME")
    monkeypatch.setenv("DAM_AUTOMATION", "1")
    monkeypatch.setattr(
        dc, "open_meteo", lambda r: ({r.observed_at.date(): r.history[0]}, None)
    )
    log = client.app.state.ledger
    now = int(time.time())
    dc.schedule(log, now)
    dc.schedule(log, now + 1)
    with log.connect() as db:
        rows = db.execute("SELECT * FROM dam_cycles").fetchall()
        assert len(rows) == len(dc.PUNE) == 4
        assert db.execute("SELECT count(*) FROM dam_mail").fetchone()[0] == 4
    for row in rows:
        name = json.loads(row["data"])["dam"]
        body = {
            "action": "report",
            "token": row["token"],
            "report": res.demo().model_dump(mode="json"),
        }
        assert client.post("/reservoir/task", json=body).status_code == 422
        body["report"]["dam"] = name
        assert client.post("/reservoir/task", json=body).is_success
        dc.analyse(client.app)
        assert client.post(
            "/reservoir/" + row["id"] + "/decision",
            json={"revision": 1, "action": "approve", "note": "Verified limits"},
        ).is_success
    results = client.get("/reservoir").json()
    assert {c["dam"] for c in results["cycles"] if c["state"] == "Monitoring"} == set(
        dc.PUNE
    )

def test_water_simulation_email(client, monkeypatch):
    smtp = MagicMock()
    monkeypatch.setattr(dc.smtplib, "SMTP_SSL", smtp)
    monkeypatch.setenv("WATER_EMAIL", "water@example.org")
    monkeypatch.setenv("SMTP_USER", "sender@example.org")
    monkeypatch.setenv("SMTP_PASSWORD", "test")
    monkeypatch.setattr(dc, "open_meteo", lambda r: ({}, "Offline"))
    log = client.app.state.ledger
    dam = next(iter(dc.PUNE))
    key = client.post("/reservoir/demo", params={"dam": dam, "notify_water": True}).json()["id"]
    dc.deliver(log, True)
    client.post("/reservoir/demo?all_dams=true&notify_water=true")
    dc.deliver(log, True)
    send = smtp.return_value.__enter__.return_value.send_message
    send.assert_called_once()
    msg = send.call_args.args[0]
    assert msg["To"] == "water@example.org"
    assert dam in msg["Subject"] and "simulation" in msg["Subject"]
    assert "reservoir.html" not in msg.get_content()
    rows = client.get("/reservoir").json()["cycles"]
    assert next(r for r in rows if r["id"] == key)["simulationEmail"] == "SMTP accepted"


def test_manual_request(client, monkeypatch):
    url = "/reservoir/request"
    params = {"dam": "Training reservoir"}
    assert client.post(url, params=params).status_code == 409
    monkeypatch.setenv("DAM_AUTOMATION", "1")
    log = client.app.state.ledger
    key = client.post(url, params=params).json()["id"]
    assert client.post(url, params=params).status_code == 409
    dc.deliver(log)
    assert client.post(url, params=params).json()["id"] == key
    dc.deliver(log)
    sent = dc.smtplib.SMTP_SSL.return_value.__enter__.return_value.send_message.call_args_list
    assert len(sent) == 2
    assert sent[0].args[0]["To"] == "WATER_EMAIL@example.org"
    links = [m.args[0].get_content().split("/reservoir.html#")[1].split()[0] for m in sent]
    assert links[0] == links[1]
    assert client.post("/reservoir/task", json={"token":links[0],"action":"view"}).is_success
    assert client.get("/reservoir").json()["cycles"][0]["reportEmail"] == "SMTP accepted"
