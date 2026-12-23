import json
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from google.genai import types

from cascade.main import create_app
from cascade.twin import CASES, analyze, report, tick


class Model:
    @property
    def models(self):
        return self

    def generate_content(self, model, contents, config):
        tools = config.tools[0].function_declarations
        context = json.loads(contents[0].parts[0].text)
        if len(contents) == 1:
            parts = [
                types.Part.from_function_call(
                    name=t.name, args={"area": context["area"]}
                )
                for t in tools
            ]
        else:
            values = [
                p.function_response.response["result"] for p in contents[-1].parts
            ]
            if len(tools) > 1:
                assert len(context["findings"]) == 4
                out = {
                    "window": values[-1]["best"]["window"],
                    "order": ["notify", "access", "supply"],
                    "verify": "Check water delivery",
                    "explanation": "Warn residents first",
                }
            else:
                out = {
                    k: {"action": v[1], "proposal": "Test specialist proposal"}
                    for k, v in values[0]["options"].items()
                }
            parts = [types.Part.from_text(text=json.dumps(out))]
        return types.GenerateContentResponse(
            candidates=[
                types.Candidate(content=types.Content(role="model", parts=parts))
            ]
        )


def test_exercises(tmp_path, monkeypatch):
    monkeypatch.setenv("TRAFFIC_EMAIL", "traffic@cascade.example")
    monkeypatch.setenv("WATER_EMAIL", "water@cascade.example")
    monkeypatch.setenv("GOV_PASSCODE", "test")
    app = create_app(db_path=tmp_path / "t.db", client=Model())
    with TestClient(app) as c:
        assert c.get("/twin").status_code == 401
        assert c.get("/incident-history").status_code == 401
        assert c.get("/incident-history/example").status_code == 401
        c.headers["Authorization"] = (
            "Bearer "
            + c.post("/auth/gov-access", json={"passcode": "test"}).json()["token"]
        )
        for k in range(len(CASES)):
            r = c.post("/twin", json={"kind": k, "gemini": True})
            key = r.json()["id"]
            i = c.get("/twin").json()["incident"]
            assert len(i["traces"]) == 6 and "Gemini response plan" in i["agent"]
            d = i["details"]
            assert d["current"] == analyze(k)["before"] and not d["history"]
            assert d["plan"][0]["kind"] == "notify"
            assert d["plan"][1]["option"] == 1
            assert i["phase"] == "Review"
            assert d["effects"] and d["pick"]["total"] == min(
                o["total"] for o in d["options"] if o["eligible"]
            )
            assert d["savings"] == d["baseline"] - d["pick"]["total"]
            base = "/twin/" + key
            assert (
                c.post(base + "/approve", headers={"Authorization": ""}).status_code
                == 401
            )
            assert i["mail"] == []
            assert c.post(base + "/approve").status_code == 200
            assert c.post(base + "/approve").status_code == 409
            notices = c.get("/twin").json()["incident"]["mail"]
            expected = {"water"} if k in (2, 3, 4, 5) else {"traffic"} if k == 7 else {"traffic","water"}
            assert len(notices) == len(expected)
            assert {m["to"] for m in notices} == {f"{dept}@cascade.example" for dept in expected}
            assert all(key in m["body"] and not m["report"] for m in notices)
            for n in range(len(d["plan"])):
                tick(app.state.ledger)
                live = c.get("/twin").json()["incident"]
                assert len(live["details"]["history"]) == n + 1
                if n < len(d["plan"]) - 1:
                    assert live["phase"] == "Executing"
            assert live["details"]["current"] == d["after"]
            assert c.get("/twin").json()["incident"]["phase"] == "Resolved"
            assert live["mail"] == notices
            schedule = live["details"]["schedule"]
            assert 480 <= schedule["review"] <= 1320
            assert 10800 <= schedule["duration"] <= 18000
            assert schedule["steps"] == sorted(set(schedule["steps"]))
            assert schedule["steps"][-1] == schedule["finish"]
            assert (
                live["details"]["broadcast"]["text"]
                in c.get("/citizen-updates", params={"area": d["area"]}).json()
            )
            assert not c.get("/citizen-updates?area=unknown").json()
            with app.state.ledger.connect() as db:
                db.execute(
                    "UPDATE demo_mail SET available=unixepoch() WHERE exercise=? AND report=1",
                    (key,),
                )
            reports = [
                m for m in c.get("/twin").json()["incident"]["mail"] if m["report"]
            ]
            assert len(reports) == len(expected)
            assert all(
                "In-Reply-To:" in m["eml"] and "Before → verified" in m["body"]
                for m in reports
            )
            assert c.post(base + "/reset").status_code == 200
            assert c.get("/twin").json()["incident"] is None
            archive = c.get("/incident-history").json()
            assert len(archive) == k + 1 and archive[0]["id"] == key
            assert archive[0]["status"] == "Resolved"
            detail = c.get("/incident-history/" + key).json()
            assert [e["phase"] for e in detail["events"]] == [
                "Planning",
                "Review",
                "Executing",
                "Resolved",
                "Reset",
            ]
            assert detail["details"]["history"] == live["details"]["history"]
            assert len(detail["mail"]) == 2 * len(expected)
            assert {m["department"].lower() for m in detail["mail"]} == expected
            with app.state.ledger.connect() as db:
                db.execute("DELETE FROM quotas")
        app.state.gemini = None
        c.post("/twin", json={"kind": 1, "gemini": True})
        assert "unavailable" in c.get("/twin").json()["incident"]["agent"]
        failed = c.get("/twin").json()["incident"]
        assert c.post("/twin/" + failed["id"] + "/approve").status_code == 409
        c.post("/distribution")
        assert len(c.get("/twin").json()["reports"]) == 2
        with app.state.ledger.connect() as db:
            db.execute(
                "UPDATE distribution SET period=date('now','-31 days') WHERE automatic=1"
            )
        tick(app.state.ledger)
        tick(app.state.ledger)
        assert len(c.get("/twin").json()["reports"]) == 4


def test_conservation():
    for j in range(30):
        r = report(datetime.now(UTC).date() - timedelta(days=j))
        assert sum(z["transfer"] for z in r["rows"]) + r["remaining"] == r["available"]
        for z in r["rows"]:
            assert len(z["daily"]) == len(z["forecast"]) == 15
            if z["transfer"] > 0:
                assert z["supply"] + z["transfer"] <= z["capacity"]
            if z["supply"] is None:
                assert z["status"] == "Unknown" and not z["transfer"]


def test_monitor(tmp_path, monkeypatch):
    from pathlib import Path
    from uuid import uuid4

    monkeypatch.setenv("GOV_PASSCODE", "test")
    app = create_app(db_path=tmp_path / "monitor.db", client=Model())
    with TestClient(app) as c:
        c.headers["Authorization"] = (
            "Bearer "
            + c.post("/auth/gov-access", json={"passcode": "test"}).json()["token"]
        )
        sample = json.loads(
            Path("examples/readings.json").read_text(encoding="utf-8-sig")
        )["readings"][0]
        sample.update(origin="observed", observed_at=datetime.now(UTC).isoformat())
        assert c.post("/water/readings", json={"readings": [sample]}).status_code == 200
        tick(app.state.ledger)
        tick(app.state.ledger)
        view = c.get("/twin").json()
        assert len(view["alerts"]) == 1 and view["observed"][0]["priority"] > 0
        sample.update(id=str(uuid4()), observed_at=datetime.now(UTC).isoformat())
        sample["segment"].update(pressure_bar=5, outlet_lps=110)
        assert c.post("/water/readings", json={"readings": [sample]}).status_code == 200
        tick(app.state.ledger)
        assert "normalized" in c.get("/twin").json()["alerts"][0]["summary"]


def test_planning_gate_and_reset(tmp_path, monkeypatch):
    from cascade import twin

    investigate = twin.investigate
    pending = []
    monkeypatch.setattr(twin, "investigate", lambda *args: pending.append(args))
    monkeypatch.setenv("GOV_PASSCODE", "test")
    app = create_app(db_path=tmp_path / "gate.db", client=Model())
    with TestClient(app) as c:
        c.headers["Authorization"] = (
            "Bearer "
            + c.post("/auth/gov-access", json={"passcode": "test"}).json()["token"]
        )
        key = c.post("/twin", json={"kind": 9, "gemini": True}).json()["id"]
        base = "/twin/" + key
        assert c.post(base + "/approve").status_code == 409
        tick(app.state.ledger)
        i = c.get("/twin").json()["incident"]
        assert i["phase"] == "Planning" and not i["details"]["history"]
        assert c.post(base + "/reset").status_code == 200
        investigate(*pending[0])
        assert c.get("/twin").json()["incident"] is None


def test_department_workflow(tmp_path, monkeypatch):
    monkeypatch.setenv("GOV_PASSCODE", "test")
    app = create_app(db_path=tmp_path / "workflow.db", client=Model())
    with TestClient(app) as c:
        c.headers["Authorization"] = (
            "Bearer "
            + c.post("/auth/gov-access", json={"passcode": "test"}).json()["token"]
        )
        key = c.post("/twin", json={"kind": 0}).json()["id"]
        assert c.post("/twin/" + key + "/approve?mode=manual").status_code == 200

        def read():
            return c.get("/twin").json()["incident"]

        def post(token, action, summary=""):
            return c.post(
                "/department-task",
                json={"token": token, "action": action, "summary": summary},
            )

        tick(app.state.ledger)
        assert not read()["details"]["history"]
        tokens = [
            m["body"].split("department.html#")[1].strip() for m in read()["mail"]
        ]
        assert len(tokens) == 2
        for token in tokens:
            assert post(token, "started").status_code == 409
            assert post(token, "accepted").status_code == 200
            assert post(token, "started").status_code == 200
            assert (
                post(token, "completed", "Approved steps complete").status_code == 409
            )
        for _ in range(7):
            tick(app.state.ledger)
        assert read()["phase"] == "Executing"
        for token in tokens:
            assert (
                post(token, "completed", "Approved steps complete").status_code == 200
            )
        tick(app.state.ledger)
        assert read()["phase"] == "Resolved"
        for job in read()["jobs"]:
            assert (
                job["approved"]
                <= job["sent"]
                <= job["accepted"]
                <= job["started"]
                <= job["completed"]
            )
            assert job["summary"] == "Approved steps complete"
        assert post(tokens[0], "view").status_code == 404
        c.post("/twin/" + key + "/reset")
        archived = c.get("/incident-history/" + key)
        assert all(token not in archived.text for token in tokens)
        assert all(
            j["summary"] == "Approved steps complete" for j in archived.json()["jobs"]
        )


def test_elapsed(tmp_path, monkeypatch):
    monkeypatch.setenv("GOV_PASSCODE", "test")
    app = create_app(db_path=tmp_path / "elapsed.db", client=Model())
    with TestClient(app) as c:
        c.headers["Authorization"] = (
            "Bearer "
            + c.post("/auth/gov-access", json={"passcode": "test"}).json()["token"]
        )
        key = c.post("/twin", json={"kind": 0, "clock": "elapsed"}).json()["id"]
        path = "/twin/" + key + "/approve"
        assert c.post(path).status_code == 409
        with app.state.ledger.connect() as db:
            db.execute(
                "UPDATE exercises SET details=json_set(details,'$.schedule.reviewDue',unixepoch()-1)"
            )
        assert c.post(path).status_code == 200
        tick(app.state.ledger)
        d = c.get("/twin").json()["incident"]["details"]
        assert not d["history"] and "broadcast" not in d
        assert d["schedule"]["finish"] - d["schedule"]["approved"] == 14400
        with app.state.ledger.connect() as db:
            db.execute(
                "UPDATE exercises SET details=json_set(details,'$.schedule.steps[0]',unixepoch()-1)"
            )
        tick(app.state.ledger)
        assert len(c.get("/twin").json()["incident"]["details"]["history"]) == 1


def test_local_email_links(tmp_path, monkeypatch):
    from email import message_from_bytes
    from email.policy import default
    from unittest.mock import MagicMock

    from cascade import twin

    for key, value in {
        "GOV_PASSCODE": "test",
        "SMTP_USER": "office@example.org",
        "SMTP_PASSWORD": "dummy",
        "TRAFFIC_EMAIL": "traffic@example.org",
        "WATER_EMAIL": "water@example.org",
        "CASCADE_PORT": "5173",
        "CASCADE_PUBLIC_URL": "",
    }.items():
        monkeypatch.setenv(key, value)
    smtp = MagicMock()
    monkeypatch.setattr(twin.smtplib, "SMTP_SSL", smtp)
    with TestClient(create_app(db_path=tmp_path / "email.db", client=Model())) as c:
        c.headers["Authorization"] = (
            "Bearer "
            + c.post("/auth/gov-access", json={"passcode": "test"}).json()["token"]
        )
        key = c.post("/twin", json={"kind": 0}).json()["id"]
        assert c.get("/twin").json()["incident"]["smtpReady"]
        assert c.post("/twin/" + key + "/approve?mode=smtp").status_code == 200
        calls = smtp.return_value.__enter__.return_value.sendmail.call_args_list
        assert len(calls) == 2
        for call, dept in zip(calls, ["Traffic", "Water"], strict=True):
            assert call.args[1] == dept.lower() + "@example.org"
            body = message_from_bytes(call.args[2], policy=default).get_content()
            token = body.split("http://127.0.0.1:5173/department.html#")[1].strip()
            result = c.post(
                "/department-task", json={"token": token, "action": "accepted"}
            )
            assert result.json()["title"].startswith(dept)
    monkeypatch.delenv("CASCADE_PUBLIC_URL")
    monkeypatch.setenv("CASCADE_PORT", "5180")
    assert twin.task_origin() == "http://127.0.0.1:5180"
    monkeypatch.setenv("CASCADE_PUBLIC_URL", "https://demo.example.org/")
    assert twin.task_origin() == "https://demo.example.org"
