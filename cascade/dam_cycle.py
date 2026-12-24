"""Persistent, officer-gated reservoir coordination."""

import asyncio
import json
import logging
import os
import secrets
import smtplib
import ssl
import time
from email.message import EmailMessage
from types import SimpleNamespace
from typing import Annotated, Literal
from uuid import uuid4

import httpx
from fastapi import Depends, HTTPException
from pydantic import Field

from .agents import Tool, run_agent
from .controls import paused
from .planning import Record
from .reservoir import IST, History, Reading, Report, alternatives, demo, open_meteo
from .twin import task_origin

DAY = 86400
SCHEMA = """
CREATE TABLE IF NOT EXISTS dam_cycles(id TEXT PRIMARY KEY,token TEXT UNIQUE,created INTEGER,demo INTEGER,state TEXT,data TEXT);
CREATE TABLE IF NOT EXISTS dam_events(id INTEGER PRIMARY KEY,cycle TEXT,at INTEGER,actor TEXT,event TEXT,body TEXT);
CREATE TABLE IF NOT EXISTS dam_mail(id INTEGER PRIMARY KEY,cycle TEXT,recipient TEXT,subject TEXT,body TEXT,status TEXT);
"""


def audit(db, key, event, body=None, actor="Cascade"):
    db.execute(
        "INSERT INTO dam_events(cycle,at,actor,event,body) VALUES(?,unixepoch(),?,?,?)",
        (key, actor, event, json.dumps(body)),
    )


def save(db, key, state, data):
    db.execute(
        "UPDATE dam_cycles SET state=?,data=? WHERE id=?",
        (state, json.dumps(data), key),
    )


# Irrigation Project Investigation Division, Pune, executive summary p.3.
PUNE = {
    "Khadakwasla Dam": ("Mutha", 1.97, 18.44167, 73.76806),
    "Panshet Dam": ("Ambi", 10.65, 18.37806, 73.61346),
    "Varasgaon Dam": ("Mose", 12.82, 18.38694, 73.6125),
    "Temghar Dam": ("Mutha", 3.71, 18.45, 73.53333),
}


def reservoirs():
    # Explicit legacy single-site configuration must not silently multiply emails.
    names = os.getenv("DAM_NAMES") or os.getenv("DAM_NAME")
    return (
        list(dict.fromkeys(n.strip() for n in names.split(",") if n.strip()))
        if names
        else list(PUNE)
    )


def site(d):
    return (
        d.get("dam")
        or d.get("report", {}).get("dam")
        or os.getenv("DAM_NAME")
        or "Legacy reservoir"
    )


def migrate(db):
    for row in db.execute(
        "SELECT id,data FROM dam_cycles WHERE json_extract(data,'$.dam') IS NULL"
    ).fetchall():
        db.execute(
            "UPDATE dam_cycles SET data=json_set(data,'$.dam',?) WHERE id=?",
            (site(json.loads(row["data"])), row["id"]),
        )


def notice(db, key, recipient, subject, body):
    simulated = db.execute("SELECT demo FROM dam_cycles WHERE id=?", (key,)).fetchone()[
        0
    ]
    dam = site(
        json.loads(
            db.execute("SELECT data FROM dam_cycles WHERE id=?", (key,)).fetchone()[0]
        )
    )
    body = dam + " · " + body
    address = "Local demo" if simulated else os.getenv(recipient + "_EMAIL", "")
    status = "Simulated" if simulated else "Queued"
    db.execute(
        "INSERT INTO dam_mail(cycle,recipient,subject,body,status) VALUES(?,?,?,?,?)",
        (key, address, subject, body, status),
    )
    audit(db, key, subject, {"to": address, "message": body, "status": status})


def start(db, now, training=False, dam=None):
    key = str(uuid4())
    data = {"deadline": now + DAY, "revision": 0, "dam": dam or reservoirs()[0]}
    db.execute(
        "INSERT INTO dam_cycles VALUES(?,?,?,?,?,?)",
        (key, secrets.token_urlsafe(32), now, training, "Requested", json.dumps(data)),
    )
    notice(
        db,
        key,
        "WATER",
        "Reservoir status report requested",
        "Submit the dam status report within 24 hours. Open the private link below to fill in the guided form or import a report.",
    )
    return key


def enabled():
    return os.getenv("DAM_AUTOMATION") == "1"


def configured():
    return bool(reservoirs()) and all(
        os.getenv(k)
        for k in (
            "OFFICER_EMAIL",
            "WATER_EMAIL",
            "SMTP_USER",
            "SMTP_PASSWORD",
            "GEMINI_API_KEY",
        )
    )


def hold(db, k, d, reason):
    db.execute(
        "UPDATE dam_mail SET status='Superseded' WHERE cycle=? AND status='Queued' AND subject!='Dam simulation started'",
        (k,),
    )
    d["exception"] = reason
    save(db, k, "On hold", d)
    notice(db, k, "OFFICER", "Reservoir plan requires review", reason)
    notice(
        db,
        k,
        "WATER",
        "Pause plan coordination",
        reason + " Submit a fresh status report for a new review.",
    )


def schedule(log, now, external=True):
    with log.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        migrate(db)
        for dam in reservoirs():
            last = db.execute(
                "SELECT max(created) FROM dam_cycles WHERE demo=0 AND coalesce(json_extract(data,'$.extraRequest'),0)=0 AND json_extract(data,'$.dam')=?",
                (dam,),
            ).fetchone()[0]
            if (
                external
                and enabled()
                and configured()
                and (not last or now - last >= 15 * DAY)
            ):
                for old in db.execute(
                    "SELECT id FROM dam_cycles WHERE demo=0 AND json_extract(data,'$.dam')=? AND state IN ('Requested','On hold','Review')",
                    (dam,),
                ).fetchall():
                    db.execute(
                        "UPDATE dam_cycles SET state='Superseded' WHERE id=?",
                        (old["id"],),
                    )
                    db.execute(
                        "UPDATE dam_mail SET status='Superseded' WHERE cycle=? AND status='Queued' AND subject!='Dam simulation started'",
                        (old["id"],),
                    )
                    audit(db, old["id"], "Superseded by next collection cycle")
                start(db, now, dam=dam)
        for row in db.execute(
            "SELECT * FROM dam_cycles WHERE state IN ('Requested','Monitoring','Review','Processing')"
        ).fetchall():
            k, d = row["id"], json.loads(row["data"])
            state = row["state"]
            if state == "Requested" and now >= d["deadline"]:
                if now >= d.get("remind", 0):
                    notice(
                        db,
                        k,
                        "WATER",
                        "Overdue dam report",
                        "The reporting deadline has passed. Submit updated readings now.",
                    )
                    if "remind" not in d:
                        notice(
                            db,
                            k,
                            "OFFICER",
                            "Dam report overdue",
                            "No report received within 24 hours. Follow up with the department.",
                        )
                    d["remind"] = now + DAY
                    save(db, k, state, d)
            elif state == "Review" and now >= d["expires"]:
                hold(db, k, d, "The report is over 24 hours old.")
            elif state == "Processing" and now > d["started"] + 1800:
                hold(db, k, d, "Analysis interrupted or timed out.")
            elif state == "Monitoring":
                if now > d["last"] + DAY:
                    hold(db, k, d, "No fresh execution reading for 24 hours.")
                elif now >= d.get("nextUpdate", 0):
                    notice(
                        db,
                        k,
                        "WATER",
                        "Daily execution update",
                        "Report current storage, flows, losses and progress through your task link.",
                    )
                    d["nextUpdate"] = now + DAY
                    save(db, k, state, d)


SIM_NOTICE = "Dam simulation started"


def queue_simulation_notice(db, key, name):
    address = os.getenv("WATER_EMAIL", "").strip()
    ready = address and os.getenv("SMTP_USER") and os.getenv("SMTP_PASSWORD")
    status = "Queued" if ready else "Email configuration missing"
    body = (
        f"{name} · Cascade started a training simulation for the Water Department. "
        "The reservoir readings are simulated. This is not a real incident or an "
        "official report request. No field action is required."
    )
    db.execute(
        "INSERT INTO dam_mail(cycle,recipient,subject,body,status) VALUES(?,?,?,?,?)",
        (key, address, SIM_NOTICE, body, status),
    )
    audit(db, key, SIM_NOTICE, {"status": status, "message": body})


def deliver(log, simulation=False):
    with log.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT m.*,c.token FROM dam_mail m JOIN dam_cycles c ON m.cycle=c.id "
            "WHERE m.status='Queued' AND c.demo=? AND (c.demo=0 OR m.subject=?) ORDER BY m.id LIMIT 1",
            (int(simulation), SIM_NOTICE),
        ).fetchone()
        if not row:
            return
        db.execute("UPDATE dam_mail SET status='Sending' WHERE id=?", (row["id"],))
        audit(
            db,
            row["cycle"],
            "SMTP submission started",
            {"message": row["id"], "subject": row["subject"]},
        )
    try:
        user = os.environ["SMTP_USER"]
        msg = EmailMessage()
        msg["From"] = user
        msg["To"] = row["recipient"]
        if simulation:
            msg["Subject"] = "[Cascade simulation] " + row["body"].split(" · ")[0] + " - training started"
            msg.set_content(row["body"] + "\n\nSimulation reference " + row["cycle"])
        else:
            msg["Subject"] = (
                "[Cascade advisory] " + row["body"].split(" · ")[0] + " · " + row["subject"]
            )
            path = (
                "/gov/water?cycle=" + row["cycle"]
                if row["subject"]
                in {
                    "Reservoir plan requires review",
                    "Review 15-day water plan",
                    "Dam report overdue",
                    "Monitoring completed",
                }
                else "/reservoir.html#" + row["token"]
            )
            msg.set_content(
                row["body"]
                + "\n\n"
                + task_origin()
                + path
                + "\n\nReference "
                + row["cycle"]
                + ". Follow verified official instructions. No physical control is automated."
            )
        with smtplib.SMTP_SSL(
            os.getenv("SMTP_HOST") or "smtp.gmail.com",
            465,
            context=ssl.create_default_context(),
            timeout=15,
        ) as smtp:
            smtp.login(user, os.environ["SMTP_PASSWORD"])
            smtp.send_message(msg)
        status = "SMTP accepted"
    except (OSError, ValueError, KeyError, smtplib.SMTPException):
        status = "Delivery failed"
    with log.connect() as db:
        db.execute("UPDATE dam_mail SET status=? WHERE id=?", (status, row["id"]))
        audit(
            db, row["cycle"], status, {"message": row["id"], "subject": row["subject"]}
        )


def submit(db, row, r, now):
    if row["state"] not in ("Requested", "On hold"):
        raise HTTPException(409, "Report already received")
    if (
        row["state"] == "On hold"
        and r.observed_at.timestamp()
        <= Report.model_validate(
            json.loads(row["data"])["report"]
        ).observed_at.timestamp()
    ):
        raise HTTPException(409, "Submit a newer observation for reassessment")
    if not 0 <= now - r.observed_at.timestamp() < DAY:
        raise HTTPException(422, "Use a report from the past 24 hours, with time zone.")
    k = row["id"]
    if not row["demo"] and r.dam != site(json.loads(row["data"])):
        raise HTTPException(422, "Reservoir identifier does not match this request")
    d = json.loads(row["data"])
    d.update(
        report=r.model_dump(mode="json"),
        expires=int(r.observed_at.timestamp()) + DAY,
        revision=d["revision"] + 1,
    )
    for field in (
        "exception",
        "plan",
        "feedback",
        "minimum",
        "updates",
        "last",
        "nextUpdate",
        "options",
        "ai",
        "reason",
    ):
        d.pop(field, None)
    db.execute(
        "UPDATE dam_mail SET status='Superseded' WHERE cycle=? AND status='Queued' AND subject!='Dam simulation started'",
        (k,),
    )
    save(db, k, "Submitted", d)
    audit(db, k, "Validated report", d["report"], "Water Department")


def analyse(app):
    log = app.state.ledger
    with log.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT * FROM dam_cycles WHERE state='Submitted' ORDER BY created LIMIT 1"
        ).fetchone()
        if not row or (not row["demo"] and not enabled()):
            return
        k, d = row["id"], json.loads(row["data"])
        d["started"] = int(time.time())
        save(db, k, "Processing", d)
    r = Report.model_validate(d["report"])
    weather, warning = (
        ({}, "No training coordinates available")
        if row["demo"] and r.dam not in PUNE
        else open_meteo(r)
    )
    options = alternatives(r, weather)
    d["options"] = [{key: v for key, v in o.items() if key != "rows"} for o in options]
    allowed = [o for o in options if o["reduction"] >= d.get("minimum", 0)]
    best = allowed[0]
    actions = {
        "losses": "Reconcile reported leakage with meter readings and request a field inspection.",
        "demand": "Review discretionary demand with the department while protecting essential supply.",
        "reserve": "Compare storage against the reserve floor and verify the next inflow estimate.",
    }
    d["actions"] = [
        {"action": v, "why": why}
        for v, why in zip(
            actions.values(),
            [
                "The daily balance includes reported losses.",
                "The model protects the essential minimum first.",
                "Historical weather increases uncertainty.",
            ],
            strict=True,
        )
    ]
    d.update(
        plan=best,
        weatherWarning=warning,
        ai="Rule-based simulation" if row["demo"] else "Gemini",
        reason="Minimise critical days, then unmet target volume, then discretionary reductions.",
    )
    error = None
    if not row["demo"]:
        tid = str(uuid4())
        with log.connect() as db:
            db.execute("INSERT INTO tasks(id,status) VALUES(?,'running')", (tid,))
            db.execute("INSERT INTO dam_tasks VALUES(?,?)", (tid, k))
            audit(db, k, "Planning started", {"task": tid})
        try:
            if not app.state.gemini or paused(log):
                raise ValueError()

            def parse(raw):
                value = json.loads(raw)
                if (
                    not isinstance(value, dict)
                    or value.get("reduction") != best["reduction"]
                    or not isinstance(value.get("reason"), str)
                    or not 10 <= len(value["reason"]) <= 800
                ):
                    raise ValueError()
                selected = value.get("actions")
                if (
                    not isinstance(selected, dict)
                    or set(selected) != set(actions)
                    or not all(
                        isinstance(v, str) and 8 <= len(v) <= 350
                        for v in selected.values()
                    )
                ):
                    raise ValueError()
                d["actions"] = [
                    {"action": actions[k], "why": v} for k, v in selected.items()
                ]
                return value["reason"]

            d["reason"] = run_agent(
                app.state.gemini.models,
                log,
                tid,
                SimpleNamespace(
                    area=r.dam, objective="Assess a 15-day water allocation proposal"
                ),
                "water",
                [
                    Tool(
                        "inspect_balance",
                        "Review daily supply and losses",
                        lambda _: {
                            "days": best["rows"],
                            "reserve": r.reserve,
                            "essential": r.essential,
                            "losses": r.leakage + r.other_losses,
                        },
                    ),
                    Tool(
                        "compare_allocations",
                        "Compare constrained alternatives",
                        lambda _: {
                            "options": d["options"],
                            "minimum": d.get("minimum", 0),
                            "feedback": d.get("feedback", ""),
                        },
                    ),
                ],
                'Select the reduction at or above minimum with fewest critical days, then least gap rounded to 7 decimals, then lowest reduction. Return JSON {"reduction":integer,"reason":"Explain the allocation, alternatives and uncertainty in plain English","actions":{"losses":"reason to reconcile meter losses","demand":"reason to review discretionary use","reserve":"reason to verify storage and inflow"}}. Order actions by priority. Explain each using report evidence. Advisory only. Never issue gate instructions or claim work occurred.',
                parse,
                risk=bool(best["critical"] or best["gap"] > 1e-7),
            )
        except Exception:  # noqa: BLE001 - redact external failures at worker boundary
            error = "Gemini unavailable or proposed an invalid plan."
        with log.connect() as db:
            db.execute(
                "UPDATE tasks SET status=?,finished_at=CURRENT_TIMESTAMP WHERE id=?",
                ("failed" if error else "completed", tid),
            )
    with log.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if (
            db.execute("SELECT state FROM dam_cycles WHERE id=?", (k,)).fetchone()[0]
            != "Processing"
        ):
            return
        audit(db, k, "Projection and decision", d)
        if (
            error
            or best["critical"]
            or best["gap"] > 1e-7
            or r.storage < r.dead + r.reserve
            or r.outflow > r.max_outflow
            or time.time() >= d["expires"]
            or (not row["demo"] and warning)
        ):
            hold(
                db,
                k,
                d,
                error
                or (
                    warning
                    if not row["demo"] and warning
                    else "Limits, shortage or freshness checks failed. Verify inputs with the department."
                ),
            )
        else:
            save(db, k, "Review", d)
            notice(db, k, "OFFICER", "Review 15-day water plan", d["reason"])
    return True


def monitor(db, row, m, note, now):
    if row["state"] != "Monitoring":
        raise HTTPException(409, "No active plan")
    k, d = row["id"], json.loads(row["data"])
    at = m.observed_at.timestamp()
    if not d["last"] < at <= now or now - at >= DAY:
        raise HTTPException(
            422,
            "Reading must be newer than the last update, within 24 hours and not in the future",
        )
    r = Report.model_validate(d["report"])
    index = (
        m.observed_at.astimezone(IST).date() - r.observed_at.astimezone(IST).date()
    ).days
    target = d["plan"]["rows"][min(14, index)]
    entry = {"reading": m.model_dump(mode="json"), "progress": note, "day": index + 1}
    d.setdefault("updates", []).append(entry)
    d["last"] = at
    audit(db, k, "Execution reading", entry, "Water Department")
    if (
        index > 14
        or m.storage < r.reserve + r.dead
        or m.storage > r.capacity
        or m.outflow > r.max_outflow
        or m.consumption < r.essential
        or any(
            abs(actual - expected) > max(1e-6, 0.1 * expected)
            for actual, expected in [
                (m.storage, target["closing"]),
                (m.demand, target["demand"]),
                (m.consumption, target["delivered"]),
                (m.inflow, target["inflow"]),
                (m.outflow, target["outflow"]),
                (m.leakage, r.leakage),
                (m.other_losses, r.other_losses),
            ]
        )
    ):
        hold(
            db,
            k,
            d,
            "Reported conditions diverge from the approved plan or operating limits.",
        )
    elif index >= 14:
        save(db, k, "Completed", d)
        notice(
            db,
            k,
            "OFFICER",
            "Monitoring completed",
            "Final daily update received. Verify departmental outcomes.",
        )
    else:
        save(db, k, "Monitoring", d)


class Decision(Record):
    revision: int
    action: Literal["approve", "reject", "modify"]
    note: str = Field(min_length=3, max_length=500)
    minimum: Literal[0, 5, 10, 15, 20] = 0


class Submission(Record):
    token: str = Field(min_length=40, max_length=64)
    action: Literal["view", "report", "update"]
    report: Report | None = None
    reading: Reading | None = None
    note: str = Field(default="", max_length=500)


def collect(log):
    # Optional department-owned feed. Fetch only from an operator-configured origin.
    url = os.getenv("DAM_FEED_URL", "")
    if not enabled() or not url.startswith("https://"):
        return
    with log.connect() as db:
        rows = db.execute(
            "SELECT id,state,data FROM dam_cycles WHERE demo=0 AND state IN ('Requested','Monitoring','On hold')"
        ).fetchall()
    for row in rows:
        d = json.loads(row["data"])
        now = time.time()
        if now < d.get("pollAfter", 0):
            continue
        state = row["state"]
        try:
            headers = {}
            if os.getenv("DAM_FEED_TOKEN"):
                headers["Authorization"] = "Bearer " + os.environ["DAM_FEED_TOKEN"]
            response = httpx.get(
                url,
                params={
                    "cycle": row["id"],
                    "kind": "reading" if state == "Monitoring" else "report",
                    "dam": site(d),
                },
                headers=headers,
                timeout=10,
            )
            response.raise_for_status()
            body = response.json() if response.status_code != 204 else None
            with log.connect() as db:
                db.execute("BEGIN IMMEDIATE")
                current = db.execute(
                    "SELECT * FROM dam_cycles WHERE id=? AND state=?",
                    (row["id"], state),
                ).fetchone()
                if not current:
                    continue
                d = json.loads(current["data"])
                if body is not None:
                    if state == "Monitoring":
                        m = Reading.model_validate(body["reading"])
                        note = body["note"]
                        if not isinstance(note, str) or not 1 <= len(note) <= 500:
                            raise ValueError()
                        if m.observed_at.timestamp() > d["last"]:
                            monitor(db, current, m, note, time.time())
                    else:
                        report = Report.model_validate(body)
                        if (
                            state == "Requested"
                            or report.observed_at.timestamp()
                            > Report.model_validate(d["report"]).observed_at.timestamp()
                        ):
                            submit(db, current, report, time.time())
        except (httpx.HTTPError, ValueError, TypeError, KeyError, HTTPException):
            with log.connect() as db:
                audit(db, row["id"], "Feed unavailable or validation failed")
        with log.connect() as db:
            db.execute(
                "UPDATE dam_cycles SET data=json_set(data,'$.pollAfter',?) WHERE id=?",
                (now + 900, row["id"]),
            )


async def worker(app, external=True):
    while True:
        try:
            await asyncio.to_thread(
                schedule, app.state.ledger, int(time.time()), external
            )
            if external:
                await asyncio.to_thread(deliver, app.state.ledger, True)
            if external and enabled() and configured():
                await asyncio.to_thread(deliver, app.state.ledger)
                await asyncio.to_thread(collect, app.state.ledger)
            for _ in range(len(PUNE) + 1):
                if not await asyncio.to_thread(analyse, app):
                    break
        except Exception:  # noqa: BLE001 - redact external failures at worker boundary
            logging.getLogger(__name__).error(
                "Reservoir worker failed. Retrying next cycle."
            )
        await asyncio.sleep(10)


def mount(app, official, review):
    @app.get("/reservoir", dependencies=[Depends(official)])
    def dashboard():
        with app.state.ledger.connect() as db:
            return {
                "enabled": enabled(),
                "configured": configured(),
                "weather": "Open-Meteo",
                "localLinks": not os.getenv("CASCADE_PUBLIC_URL", "").strip(),
                "dams": [
                    {
                        "name": name,
                        "river": PUNE[name][0] if name in PUNE else None,
                        "capacityTmc": PUNE[name][1] if name in PUNE else None,
                        "scheduled": name in reservoirs(),
                    }
                    for name in dict.fromkeys([*PUNE, *reservoirs()])
                ],
                "cycles": [
                    {
                        "id": r["id"],
                        "dam": site(json.loads(r["data"])),
                        "created": r["created"],
                        "demo": bool(r["demo"]),
                        "reportEmail": next((m[0] for m in db.execute(
                            "SELECT status FROM dam_mail WHERE cycle=? AND subject='Reservoir status report requested' ORDER BY id DESC LIMIT 1",
                            (r["id"],),
                        )), None) if not r["demo"] else None,
                        "simulationEmail": next((m[0] for m in db.execute(
                            "SELECT status FROM dam_mail WHERE cycle=? AND subject=?",
                            (r["id"], SIM_NOTICE),
                        )), None),
                        "state": r["state"],
                        "data": json.loads(r["data"]),
                        "audit": [
                            dict(e)
                            for e in db.execute(
                                "SELECT at,actor,event,body FROM dam_events WHERE cycle=? ORDER BY id DESC",
                                (r["id"],),
                            )
                        ],
                    }
                    for r in db.execute(
                        """SELECT * FROM (SELECT *,rowid AS sequence,row_number() OVER(PARTITION BY json_extract(data,'$.dam'),demo ORDER BY rowid DESC) AS rank FROM dam_cycles) WHERE rank<=12 ORDER BY sequence DESC"""
                    )
                ],
            }

    @app.post("/reservoir/request")
    def request_report(dam: str, user: Annotated[dict, Depends(review)]):
        if dam not in reservoirs():
            raise HTTPException(422, "Select a scheduled dam")
        if not enabled() or not configured():
            raise HTTPException(409, "Enable dam automation and complete email and AI setup first.")
        with app.state.ledger.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            now = int(time.time())
            rows = db.execute(
                "SELECT * FROM dam_cycles WHERE demo=0 AND json_extract(data,'$.dam')=? ORDER BY rowid DESC",
                (dam,),
            ).fetchall()
            pending = next((r for r in rows if r["state"] == "Requested"), None)
            if pending:
                key = pending["id"]
                if db.execute(
                    "SELECT 1 FROM dam_mail WHERE cycle=? AND status IN ('Queued','Sending') AND subject IN ('Reservoir status report requested','Overdue dam report')",
                    (key,),
                ).fetchone():
                    raise HTTPException(409, "A report email is already in progress.")
                deadline = json.loads(pending["data"])["deadline"]
                notice(db, key, "WATER", "Reservoir status report requested",
                       "Please submit current dam readings using the private report link. "
                       + ("This report is overdue." if now >= deadline else "The original deadline still applies."))
            else:
                if any(r["state"] in ("Submitted", "Processing", "Review") for r in rows):
                    raise HTTPException(409, "Finish the current analysis or review first.")
                key = start(db, now, dam=dam)
                if rows:
                    db.execute("UPDATE dam_cycles SET data=json_set(data,'$.extraRequest',1) WHERE id=?", (key,))
            audit(db, key, "Manual report request", {"resend": bool(pending)}, user["user"])
        return {"id": key}

    @app.post("/reservoir/demo", dependencies=[Depends(review)])
    def training(dam: str = "", all_dams: bool = False, notify_water: bool = False):
        names = list(dict.fromkeys([*PUNE, *reservoirs()]))
        if dam and dam not in names:
            raise HTTPException(422, "Select a listed dam")
        with app.state.ledger.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            now = int(time.time())
            ids = []
            for name in names if all_dams else [dam or names[0]]:
                key = start(db, now, True, name)
                report = demo()
                report.dam = name
                if name in PUNE:
                    _, _, report.latitude, report.longitude = PUNE[name]
                submit(
                    db,
                    db.execute(
                        "SELECT * FROM dam_cycles WHERE id=?", (key,)
                    ).fetchone(),
                    report,
                    time.time(),
                )
                if notify_water and not all_dams:
                    queue_simulation_notice(db, key, name)
                ids.append(key)
        return {"id": ids[0], "ids": ids}

    @app.post("/reservoir/task")
    def department(x: Submission):
        with app.state.ledger.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT * FROM dam_cycles WHERE token=? AND demo=0", (x.token,)
            ).fetchone()
            if not row or not enabled():
                raise HTTPException(404, "Task unavailable")
            d = json.loads(row["data"])
            if x.action == "report" and x.report:
                submit(db, row, x.report, time.time())
            elif x.action == "update" and x.reading and x.note.strip():
                monitor(db, row, x.reading, x.note, time.time())
            elif x.action == "view":
                return {
                    "state": row["state"],
                    "dam": site(d),
                    "deadline": d["deadline"],
                    "plan": d.get("plan") if row["state"] == "Monitoring" else None,
                    "exception": d.get("exception"),
                    "actions": d.get("actions")
                    if row["state"] == "Monitoring"
                    else None,
                    "template": {
                        **dict.fromkeys(Report.model_fields),
                        "dam": site(d),
                        "history": [
                            dict.fromkeys(History.model_fields) for _ in range(7)
                        ],
                    }
                    if row["state"] != "Monitoring"
                    else dict.fromkeys(Reading.model_fields),
                }
            else:
                raise HTTPException(
                    422, "Submit the required readings and a progress note for updates"
                )
        return {"saved": True}

    @app.post("/reservoir/{key}/decision")
    def decide(key: str, x: Decision, user: Annotated[dict, Depends(review)]):
        with app.state.ledger.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM dam_cycles WHERE id=?", (key,)).fetchone()
            if not row or row["state"] != "Review":
                raise HTTPException(409, "This plan is not waiting for approval")
            d = json.loads(row["data"])
            if x.revision != d["revision"] or time.time() >= d["expires"]:
                raise HTTPException(409, "Stale revision. Refresh the dashboard.")
            audit(db, key, x.action, x.model_dump(), user["user"])
            if x.action == "modify":
                d.update(revision=d["revision"] + 1, minimum=x.minimum, feedback=x.note)
                d.pop("plan", None)
                save(db, key, "Submitted", d)
            elif x.action == "reject":
                save(db, key, "Rejected", d)
                notice(db, key, "WATER", "Water plan rejected", x.note)
            else:
                if not row["demo"] and (
                    not enabled()
                    or not configured()
                    or db.execute(
                        "SELECT 1 FROM dam_cycles WHERE demo=0 AND state='Monitoring' AND json_extract(data,'$.dam')=?",
                        (site(d),),
                    ).fetchone()
                ):
                    raise HTTPException(
                        409,
                        "Check configuration or wait for the previous monitoring cycle to close.",
                    )
                d["last"] = time.time()
                d["nextUpdate"] = d["last"] + DAY // 2
                save(db, key, "Monitoring", d)
                notice(
                    db,
                    key,
                    "WATER",
                    "Approved 15-day advisory plan",
                    "Acknowledge progress by submitting daily readings. Follow official limits and verify conditions before field work. "
                    + x.note,
                )
        return {"saved": True}

    @app.post("/reservoir/{key}/simulate", dependencies=[Depends(review)])
    def simulate(key: str):
        with app.state.ledger.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT * FROM dam_cycles WHERE id=? AND demo=1 AND state='Monitoring'",
                (key,),
            ).fetchone()
            if not row:
                raise HTTPException(409, "Approve a training plan first")
            d = json.loads(row["data"])
            reading = Reading.model_validate(
                {k: d["report"][k] for k in Reading.model_fields}
            )
            reading.observed_at = demo().observed_at
            reading.storage = 0
            monitor(db, row, reading, "Synthetic exception exercise", time.time())
        return {"saved": True}
