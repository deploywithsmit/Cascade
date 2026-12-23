"""Officer-only synthetic investigations using Cascade's agent and audit loop."""

import json
import math
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID, uuid4

from fastapi import Depends, HTTPException, Query

from .agents import AgentError, Tool, run_agent
from .controls import paused, provider_result
from .telemetry import mount_telemetry, record_scenario
from .water import (
    Scenario,
    compare,
    demo,
    forecast,
    inspect_pipe,
    logistics,
    reuse,
    roads,
    stale,
)


def now():
    return datetime.now(UTC).isoformat()


def steps(x, a):
    return [
        ("water", {"aquapulse": lambda: inspect_pipe(x)}),
        (
            "civic-complaints",
            {
                "correlate": lambda: {
                    "area": x.area,
                    "reports": x.reports,
                    "corroboration": bool(x.reports and a["aquapulse"]["loss_lps"]),
                    "verified": False,
                }
            },
        ),
        ("distribution", {"distribution": lambda: logistics(x, a["aquapulse"])}),
        ("reuse", {"reuse": lambda: reuse(x)}),
        (
            "water",
            {
                "jalsankalp": lambda: forecast(x, a["aquapulse"], a["reuse"]),
                "review_shortage": lambda: {
                    "options": a["jalsankalp"].get("pani_kapat", []),
                    "warning": a["jalsankalp"].get("warning"),
                },
            },
        ),
        ("traffic", {"traffic": lambda: roads(x, a["aquapulse"])}),
        ("coordinator", {"simulate_response": lambda: compare(x, a)}),
    ]


def preview(x):
    a = {}
    for _, tools in steps(x, a):
        for name, fn in tools.items():
            a[name] = fn()
    return a


def summary(a):
    return {
        k: v
        if k != "jalsankalp"
        else {key: value for key, value in v.items() if key != "scenarios"}
        for k, v in a.items()
    }


def finding(stage, evidence):
    """Only tool-backed facts can be passed on or published as operational status."""
    r = evidence[stage]
    if stage == "aquapulse":
        return f"{r['next']}. Suspected loss estimate {r['loss_lps']:g} L/s."
    if stage == "correlate":
        return f"{r['reports']} area reports. Field verification still required."
    if stage == "distribution":
        count = sum(len(z["trips"]) for z in r["zones"])
        return f"{count} proposed tanker trips. Remaining gap {r['unserved_m3']:g} m³."
    if stage == "reuse":
        return (
            f"Potential industrial substitution {r['industrial_mcm']:g} MCM per month."
        )
    if stage == "jalsankalp":
        if "warning" in r:
            return r["warning"]
        return f"{r['policy']} · {len(r['pani_kapat'])} months flagged for conservation review."
    if stage == "traffic":
        if not r["roads"]:
            return "No pipeline closure proposed."
        return (
            f"Diversion for review via {r['diversion']}."
            if r["diversion"]
            else "No eligible diversion."
        )
    if stage == "simulate_response":
        return (
            "Recommendation for review — "
            + r["recommendation"]
            + ". "
            + " ".join(r["actions"])
        )
    raise ValueError("No evidence for finding")


def investigate(models, log, task, x, incident, a, messages, save):
    chain = steps(x, a)
    for index, (agent, functions) in enumerate(chain):
        names = list(functions)
        msg = {
            "task_id": task,
            "incident_id": incident,
            "source_agent": agent,
            "target_agent": chain[index + 1][0]
            if index + 1 < len(chain)
            else "officer",
            "objective": x.objective,
            "input_refs": list(a),
            "requested_action": names[0],
            "permitted_scope": "synthetic review only",
            "status": "running",
            "tool_calls": [],
            "result": {},
            "evidence_refs": names,
            "confidence": "scenario only",
            "assumptions": ["Synthetic", str(x.observed_at), x.policy],
            "warnings": [],
            "created_at": now(),
            "completed_at": None,
        }
        messages.append(msg)
        save()

        def execute(name, functions=functions, msg=msg):
            result = functions[name]()
            a[name] = result
            msg["tool_calls"].append(name)
            save()
            return (
                summary({name: result})[name]
                if name != "jalsankalp"
                else {
                    **summary(a)[name],
                    "deficits": {
                        k: [m["deficit"] for m in v]
                        for k, v in result.get("scenarios", {}).items()
                    },
                }
            )

        tools = [
            Tool(
                n,
                "Evaluate " + n + " using scenario and prior evidence",
                lambda _, n=n: execute(n),
            )
            for n in functions
        ]

        def check_constraints(_, stage=names[0], msg=msg):
            if stage not in a:
                raise KeyError(stage)
            checks = {
                "aquapulse": lambda: {
                    "field_required": [
                        s["sensor"]
                        for s in a["aquapulse"]["candidates"]
                        if s["status"] != "normal"
                    ]
                },
                "correlate": lambda: {
                    "unverified": x.reports,
                    "onsite_check": bool(x.reports or a["aquapulse"]["warning"]),
                },
                "distribution": lambda: {
                    "extra_trucks": math.ceil(
                        a["distribution"]["unserved_m3"] / x.truck_m3
                    )
                    if x.truck_m3
                    else None
                },
                "reuse": lambda: {
                    "delivery_margin": x.budget - x.delivery_cost,
                    "allowed": x.permitted,
                    "quality": x.quality,
                },
                "jalsankalp": lambda: {
                    "policy": x.policy,
                    "sector_caps": x.entitlement,
                    "unit": x.unit,
                    "protected": x.essential,
                },
                "traffic": lambda: {
                    "blocked": x.restricted,
                    "emergency_access": x.emergency_access,
                    "times": x.routes_min,
                },
                "simulate_response": lambda: {
                    "recheck": compare(x, a),
                    "authority": "Officer simulation review only",
                },
            }
            answer = checks[stage]()
            msg["tool_calls"].append("check_constraints")
            msg["result"]["check"] = answer
            save()
            return answer

        tools.append(
            Tool(
                "check_constraints",
                "Optional after primary result. Inspect limits and exceptions for this stage.",
                check_constraints,
                optional=True,
            )
        )

        def parse(raw, agent=agent, msg=msg):
            obj = json.loads(raw)
            if (
                not isinstance(obj, dict)
                or not isinstance(obj.get("reason"), str)
                or not obj["reason"].strip()
            ):
                raise ValueError()
            if (
                agent == "coordinator"
                and obj.get("decision") != a["simulate_response"]["recommendation"]
            ):
                raise ValueError()
            return {
                "reason": finding(msg["requested_action"], a),
                "evidence_focus": obj["focus"]
                if isinstance(obj.get("focus"), str)
                and obj["focus"] in a[msg["requested_action"]]
                else None,
                "decision": a["simulate_response"]["recommendation"]
                if agent == "coordinator"
                else msg["target_agent"],
            }

        instruction = 'Synthetic only. Return JSON {"reason":"short evidence-based finding and proposed next step"}. '
        instruction += " Include focus, the key from your primary result that most affects the recommendation. If uncertain about constraints after the primary result, use check_constraints once before answering."
        if "jalsankalp" in names:
            instruction += "First call jalsankalp. Then use review_shortage to check the returned deficits."
        if agent == "coordinator":
            instruction += " Combine findings including supply, reuse, conservation and roads. Include JSON key decision copying recommendation exactly. Escalate any unsafe option."
        try:
            result = run_agent(
                models,
                log,
                task,
                x,
                agent,
                tools,
                instruction,
                parse,
                context={
                    "prior": summary(a),
                    "findings": [m["result"] for m in messages[:-1]],
                },
                risk=agent == "coordinator"
                and (
                    a["aquapulse"]["loss_lps"] > 0
                    or bool(a["jalsankalp"].get("pani_kapat"))
                ),
            )
            msg.update(status="completed", result={**msg["result"], **result})
        except Exception:
            msg.update(
                status="failed",
                warnings=["Investigation incomplete. Escalate to officer."],
            )
            raise
        finally:
            msg["completed_at"] = now()
            save()
    return {
        "water_review": {
            **messages[-1]["result"],
            "actions": a["simulate_response"]["actions"],
        }
    }


def mount(app, official, write):
    mount_telemetry(app, official, write)
    auth = [Depends(official)]

    @app.get("/water/demo/{kind}", dependencies=auth)
    def fixture(kind: Literal["dam", "leak", "combined"]):
        return demo(kind)

    @app.post("/water/preview", dependencies=auth)
    def calculate(x: Scenario):
        return preview(x)

    @app.get("/water", dependencies=auth)
    def history(limit: int = Query(10, ge=1, le=50), offset: int = Query(0, ge=0)):
        log = app.state.ledger
        with log.connect() as db:
            rows = db.execute(
                """SELECT w.*,v.officer_session,t.status,t.started_at,t.error,coalesce(i.action,d.decision) decision,d.note,d.decided_at,
                (SELECT group_concat(department || ' · ' || status || ' · ' || updated || ' UTC', ' / ') FROM plan_mail WHERE task_id=w.task_id) mail_status
                FROM water_runs w JOIN tasks t ON t.id=w.task_id LEFT JOIN decisions d ON d.task_id=t.id LEFT JOIN interventions i ON i.task_id=t.id LEFT JOIN reviewers v ON v.task_id=t.id ORDER BY w.rowid DESC LIMIT ? OFFSET ?""",
                (limit, offset),
            ).fetchall()
            incidents = [
                dict(i)
                for i in db.execute(
                    "SELECT * FROM incidents ORDER BY updated DESC LIMIT ? OFFSET ?",
                    (limit, offset),
                )
            ]
        return {
            "incidents": incidents,
            "runs": [
                {
                    **r,
                    **{
                        k: json.loads(r[k]) for k in ("payload", "evidence", "messages")
                    },
                }
                for r in rows
            ],
        }

    @app.post("/water/investigate/{event}", dependencies=[Depends(write)])
    def run(event: UUID, x: Scenario):
        log = app.state.ledger
        task = str(uuid4())
        incident = task
        with log.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            old = db.execute(
                "SELECT task_id,payload FROM water_runs WHERE event=?", (str(event),)
            ).fetchone()
            if old:
                if old["payload"] != x.model_dump_json():
                    raise HTTPException(409, "Event already used")
                return log.task(old["task_id"])
            if (
                db.execute(
                    "SELECT count(*) FROM water_runs w JOIN tasks t ON t.id=w.task_id WHERE started_at>datetime('now','-1 minute')"
                ).fetchone()[0]
                >= 6
            ):
                raise HTTPException(429, "Wait before starting another investigation")
            db.execute("INSERT INTO tasks(id,status) VALUES(?,'running')", (task,))
            db.execute(
                "INSERT INTO water_runs VALUES(?,?,?,'{}','[]',0)",
                (task, str(event), x.model_dump_json()),
            )
            record_scenario(db, x, event)
            for r in inspect_pipe(x)["candidates"]:
                key = x.project + "/" + r["segment"]
                row = db.execute(
                    "SELECT * FROM incidents WHERE segment=?", (key,)
                ).fetchone()
                if row and row["updated"] >= x.observed_at.astimezone(UTC).isoformat():
                    continue
                if r["loss_lps"]:
                    active = row and row["state"] != "verified repair"
                    incident = row["incident"] if active else str(uuid4())
                    stamp = x.observed_at.astimezone(UTC).isoformat()
                    db.execute(
                        "INSERT OR REPLACE INTO incidents VALUES(?,?,?,?,?,?)",
                        (
                            key,
                            incident,
                            row["opened"] if active else stamp,
                            stamp,
                            r["status"],
                            task,
                        ),
                    )
                elif (
                    row
                    and r["status"] == "normal"
                    and x.field_confirmed
                    and abs(r["drop_bar"]) < x.threshold_bar
                    and row["state"] != "verified repair"
                ):
                    db.execute(
                        "UPDATE incidents SET state='verified repair',updated=?,task_id=? WHERE segment=?",
                        (x.observed_at.astimezone(UTC).isoformat(), task, key),
                    )
        a = {}
        messages = []

        def save():
            with log.connect() as db:
                db.execute(
                    "UPDATE water_runs SET evidence=?,messages=? WHERE task_id=?",
                    (json.dumps(a), json.dumps(messages), task),
                )

        blocked = paused(log)
        try:
            if blocked:
                raise AgentError(
                    "Provider paused after repeated failures. Retry in one minute."
                )
            if not app.state.gemini:
                raise AgentError("Gemini unavailable")
            result = investigate(
                app.state.gemini.models, log, task, x, incident, a, messages, save
            )
        except Exception as exc:
            if log.task(task)["status"] == "cancelled":
                raise HTTPException(409, "Cancelled") from exc
            if not blocked:
                provider_result(log, False)
            reason = str(exc) if isinstance(exc, AgentError) else "Investigation failed"
            log.finish(task, error=reason)
            raise HTTPException(502, {"task_id": task, "error": reason}) from exc
        provider_result(log, True)
        with log.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            if (
                db.execute("SELECT status FROM tasks WHERE id=?", (task,)).fetchone()[0]
                != "running"
            ):
                raise HTTPException(409, "Cancelled")
            db.execute(
                "UPDATE water_runs SET allowed=? WHERE task_id=?",
                (a["simulate_response"]["approval_allowed"] and not stale(x), task),
            )
            db.execute(
                "UPDATE tasks SET status='completed',finished_at=CURRENT_TIMESTAMP,result=? WHERE id=?",
                (json.dumps(result), task),
            )
        return log.task(task)
