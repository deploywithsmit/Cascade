"""Synthetic district exercises and rolling water accounts."""

import json
import logging
import math
import os
import secrets
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from email.policy import SMTP
from email.utils import format_datetime
from types import SimpleNamespace
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import BackgroundTasks, Depends, HTTPException
from pydantic import Field

from .agents import Tool, run_agent
from .controls import paused, throttle
from .planning import Record
from .simulation import find_best_window, simulate_impact

AREAS = [
    "Kothrud",
    "Shivajinagar",
    "Yerawada",
    "Hadapsar",
    "Swargate",
    "Katraj",
]
POP = [9200, 7600, 11300, 6300, 8200, 4800]
# Name, district, dependency graph root, pressure, loss L/s, delivery %, congestion, reports, mitigation
CASES = [
    (
        "Pipeline burst",
        1,
        "pipe_repair",
        0.8,
        95,
        20,
        85,
        17,
        "Isolate the damaged main after securing backup water and emergency access",
    ),
    (
        "Major leakage",
        2,
        "water_leak",
        1.6,
        65,
        62,
        55,
        8,
        "Inspect joints, prepare a bypass and patch the leak",
    ),
    (
        "Residential shortage",
        0,
        "supply_delay",
        1.5,
        0,
        48,
        30,
        13,
        "Check for blockage and route surplus water to residential tanks",
    ),
    (
        "Excess supply",
        3,
        "waterlogging",
        5.8,
        0,
        148,
        42,
        5,
        "Review the inlet regulator and redirect excess to low tanks",
    ),
    (
        "Pump failure",
        4,
        "water_shutdown",
        0,
        0,
        0,
        32,
        19,
        "Verify power and arrange standby pumping with tanker cover",
    ),
    (
        "Demand surge",
        2,
        "low_pressure",
        2,
        0,
        72,
        38,
        11,
        "Stagger nonessential demand and schedule extra supply",
    ),
    (
        "Maintenance closure",
        5,
        "road_closure",
        3,
        0,
        83,
        78,
        4,
        "Stage excavation and mark a protected diversion",
    ),
    (
        "Repair congestion",
        3,
        "traffic_congestion",
        4,
        0,
        98,
        97,
        14,
        "Reroute through the perimeter road and protect ambulance access",
    ),
    (
        "Complaint cluster",
        0,
        "civic_complaints",
        2.4,
        0,
        86,
        48,
        38,
        "Group duplicate reports and request a joint field inspection",
    ),
    (
        "Cascade failure",
        4,
        "pipe_repair",
        0.5,
        110,
        10,
        98,
        47,
        "Secure hospital backup, isolate the damaged main and phase the road diversion",
    ),
]
SCHEMA = """
CREATE TABLE IF NOT EXISTS dispatch(
 exercise TEXT, department TEXT, token TEXT UNIQUE, approved INTEGER DEFAULT(unixepoch()),
 sent INTEGER,accepted INTEGER,started INTEGER,completed INTEGER,summary TEXT,error TEXT,
 PRIMARY KEY(exercise,department));
CREATE TABLE IF NOT EXISTS demo_mail(
 exercise TEXT, department TEXT, report INTEGER, available INTEGER, message TEXT,
 PRIMARY KEY(exercise,department,report));
CREATE TABLE IF NOT EXISTS exercises(id TEXT PRIMARY KEY,kind INTEGER,phase TEXT,details TEXT,agent TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,actor TEXT,reviewer TEXT);
CREATE TABLE IF NOT EXISTS exercise_events(
 exercise TEXT, phase TEXT, actor TEXT, at INTEGER DEFAULT(unixepoch()));
CREATE INDEX IF NOT EXISTS event_incident ON exercise_events(exercise);
CREATE TRIGGER IF NOT EXISTS exercise_phase_changed AFTER UPDATE OF phase ON exercises
WHEN NEW.phase != OLD.phase
BEGIN
 INSERT INTO exercise_events(exercise,phase,actor)
 VALUES(NEW.id,NEW.phase,CASE WHEN NEW.phase IN ('Executing','Reset') THEN NEW.reviewer END);
END;
CREATE TRIGGER IF NOT EXISTS exercise_created AFTER INSERT ON exercises
BEGIN
 INSERT INTO exercise_events(exercise,phase,actor) VALUES(NEW.id,NEW.phase,NEW.actor);
END;
CREATE TABLE IF NOT EXISTS distribution(id INTEGER PRIMARY KEY,created TEXT DEFAULT CURRENT_TIMESTAMP,period TEXT,automatic INTEGER,body TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS periodic ON distribution(period) WHERE automatic=1;
CREATE TABLE IF NOT EXISTS sensor_events(id INTEGER PRIMARY KEY, project TEXT,sensor TEXT, sample TEXT, summary TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS monitor(sensor TEXT,project TEXT,sample TEXT,status TEXT,checked TEXT,PRIMARY KEY(sensor,project));
"""


def classify(s, d):
    if s is None:
        return "Unknown"
    return (
        "Critical"
        if s < 0.5 * d
        else "Low"
        if s < 0.95 * d
        else "Excess"
        if s > 1.1 * d
        else "Adequate"
    )


def report(end):
    rows = []
    for i, name in enumerate(AREAS):
        demand = [
            round(
                POP[i]
                * 0.135
                * (1 + 0.065 * math.sin((end.toordinal() + j) * 0.9) + 0.002 * j)
            )
            for j in range(15)
        ]
        supply = [
            round(
                v
                * (
                    [0.78, 1.22, 1.01, 1.3, 0.42, 0][i]
                    + (0.04 * math.cos(j) if i != 5 else 0)
                )
            )
            for j, v in enumerate(demand)
        ]
        if i == 4:
            supply[6] = 0
        if i == 5:
            supply = [None] * 15
        d = sum(demand)
        s = sum(supply) if i != 5 else None
        future = [round(demand[j % 7 + 8] * 1.02) for j in range(15)]
        rows.append(
            {
                "name": name,
                "population": POP[i],
                "daily": supply,
                "needs": demand,
                "demand": d,
                "supply": s,
                "status": classify(s, d),
                "forecast": future,
                "next": sum(future),
                "capacity": round(POP[i] * 0.155 * 15),
                "leak": round(s * 0.035) if s else 0,
                "transfer": 0,
            }
        )
    reserve = 1500
    pool = reserve
    known = [r for r in rows if r["supply"] is not None]
    for r in known:
        r["transfer"] = -max(0, r["supply"] - max(r["next"], r["demand"]))
        pool -= r["transfer"]
    for r in sorted(known, key=lambda a: (a["supply"] / a["next"], -a["population"])):
        if not r["transfer"]:
            r["transfer"] = min(
                pool, max(0, min(r["capacity"], r["next"]) - r["supply"])
            )
            pool -= r["transfer"]
    return {
        "start": str(end - timedelta(days=14)),
        "end": str(end),
        "rows": rows,
        "available": reserve,
        "remaining": pool,
        "recommendations": [
            f"{r['name']} · "
            + (
                "Verify monitoring before allocating"
                if r["supply"] is None
                else f"Increase by {r['transfer']:,} m³"
                if r["transfer"] > 0
                else f"Release {-r['transfer']:,} m³ to the shared pool"
                if r["transfer"] < 0
                else "Maintain allocation"
            )
            + (
                f" · {r['next'] - r['supply'] - r['transfer']:,} m³ unmet, review backup supply"
                if r["supply"] is not None and r["next"] > r["supply"] + r["transfer"]
                else ""
            )
            for r in rows
        ],
        "efficiency": round(
            100
            * sum(min(r["supply"], r["demand"]) for r in known)
            / sum(r["supply"] for r in known),
            1,
        ),
        "waste": sum(max(0, r["supply"] - r["demand"]) for r in known),
        "leak": sum(r["leak"] for r in known),
    }


def save_report(db, end, automatic):
    db.execute(
        "INSERT OR IGNORE INTO distribution(period,automatic,body) VALUES(?,?,?)",
        (str(end), automatic, json.dumps(report(end))),
    )


def tick(log):
    from .telemetry import describe

    today = datetime.now(UTC).date()
    with log.connect() as db:
        last = db.execute(
            "SELECT max(period) FROM distribution WHERE automatic=1"
        ).fetchone()[0]
        end = (
            datetime.fromisoformat(last).date() + timedelta(days=15)
            if last
            else today - timedelta(days=1)
        )
        while end < today:
            save_report(db, end, 1)
            end += timedelta(days=15)
        for r in db.execute(
            """SELECT * FROM (SELECT *,row_number() OVER (PARTITION BY project,sensor ORDER BY observed DESC,rowid DESC) AS n FROM observations WHERE origin='observed') WHERE n=1"""
        ).fetchall():
            obs = describe(r)
            a = obs["analysis"]
            status = a["status"]
            seg = obs["segment"]
            if status == "normal" and seg["pressure_bar"] < seg["minimum_bar"]:
                status = "Low service pressure"
            if (
                status == "normal"
                and seg["pipe"]
                and seg["pressure_bar"] > seg["pipe"]["max_bar"]
            ):
                status = "Above pressure limit"
            previous = db.execute(
                "SELECT status FROM monitor WHERE sensor=? AND project=?",
                (r["sensor"], r["project"]),
            ).fetchone()
            previous = json.loads(previous[0]).get("alert") if previous else None
            if status != previous and (previous or status != "normal"):
                db.execute(
                    "INSERT INTO sensor_events(project,sensor,sample,summary) VALUES(?,?,?,?)",
                    (
                        r["project"],
                        r["sensor"],
                        r["id"],
                        "Readings normalized · verify in field"
                        if status == "normal"
                        else status,
                    ),
                )
            obs["alert"] = status
            obs["priority"] = (
                0
                if status == "normal"
                else seg["population"] * (3 if a["severity"] == "high" else 1)
                + int(a["loss_lps"])
            )
            obs["advice"] = (
                "Refresh or calibrate sensor before planning"
                if not obs["usable"]
                else "Request a field inspection and confirm supply continuity"
                if status != "normal"
                else "Continue monitoring"
            )
            db.execute(
                "INSERT OR REPLACE INTO monitor VALUES(?,?,?,?,CURRENT_TIMESTAMP)",
                (r["sensor"], r["project"], r["id"], json.dumps(obs)),
            )
        for case in db.execute(
            "SELECT id,details FROM exercises WHERE phase='Executing'"
        ).fetchall():
            details = json.loads(case["details"])
            mode = details.get("dispatch", "auto")
            schedule = details.get("schedule")
            if (
                schedule
                and schedule["mode"] == "elapsed"
                and datetime.now(UTC).timestamp()
                < schedule["steps"][len(details["history"])]
            ):
                continue
            if mode != "auto":
                jobs = db.execute(
                    "SELECT * FROM dispatch WHERE exercise=?", (case["id"],)
                ).fetchall()
                owner = details["plan"][len(details["history"])]["agent"]
                if any(
                    (owner == "coordinator" and not j["completed"])
                    or (j["department"].lower() == owner and not j["started"])
                    for j in jobs
                ):
                    continue
            phase = advance(details) if details.get("plan") else "Failed"
            if schedule and details.get("history"):
                step = details["history"][-1]
                step["scenarioTime"] = (
                    schedule["steps"][len(details["history"]) - 1]
                    if schedule["mode"] == "accelerated"
                    else int(datetime.fromisoformat(step["time"]).timestamp())
                )
                if phase == "Resolved":
                    localized = datetime.fromtimestamp(
                        step["scenarioTime"], UTC
                    ) + timedelta(hours=5, minutes=30)
                    details["broadcast"] = {
                        "at": step["scenarioTime"],
                        "audience": details["area"] + " residents",
                        "status": "Demo only",
                        "text": f"Cascade simulation · {details['area']} · {details['name']} resolved at {localized:%H:%M IST on %d %b}. Service restoration has been verified. Please report any remaining issues through the citizen portal.",
                    }
            db.execute(
                "UPDATE exercises SET phase=?,details=? WHERE id=? AND phase='Executing'",
                (phase, json.dumps(details), case["id"]),
            )

            if mode == "auto" and details.get("history"):
                step = details["plan"][len(details["history"]) - 1]
                dept = step["agent"].title()
                db.execute(
                    "UPDATE dispatch SET started=coalesce(started,unixepoch()), accepted=coalesce(accepted,unixepoch()) WHERE exercise=? AND department=?",
                    (case["id"], dept),
                )
                if not any(
                    x["agent"] == step["agent"]
                    for x in details["plan"][len(details["history"]) :]
                ):
                    db.execute(
                        "UPDATE dispatch SET completed=unixepoch() WHERE exercise=? AND department=?",
                        (case["id"], dept),
                    )
            if phase == "Resolved" and mode == "auto":
                deliver_mail(db, case["id"], details, report=True)


def deliver_mail(db, task, d, *, report=False):
    mode = d.get("dispatch", "auto")
    office = "command@cascade.example"
    for dept, owner, keys, request in [
        (
            "Traffic",
            "traffic",
            [ROAD],
            "Manage traffic immediately and protect emergency access.",
        ),
        (
            "Water",
            "water",
            [PRESSURE, LOSS, SUPPLY],
            "Start the approved water response immediately and maintain backup service.",
        ),
    ]:
        address = (
            os.getenv(dept.upper() + "_EMAIL") or dept.lower() + "@cascade.example"
        )
        if dept not in email_departments(d):
            continue
        if mode == "smtp":
            address = os.environ[dept.upper() + "_EMAIL"]
            office = os.environ["SMTP_USER"]
        if not report:
            token = secrets.token_urlsafe(32)
            db.execute(
                "INSERT INTO dispatch(exercise,department,token,sent) VALUES(?,?,?,CASE WHEN ?='smtp' THEN NULL ELSE unixepoch() END)",
                (task, dept, token, mode),
            )
        when = datetime.now(UTC) + timedelta(seconds=10 if report else 0)
        msg = EmailMessage(policy=SMTP)
        msg["From"], msg["To"] = (address, office) if report else (office, address)
        msg["Date"] = format_datetime(when)
        ref = f"<{task}.{dept.lower()}@cascade.example>"
        msg["Message-ID"] = ref if not report else ref.replace("@", ".report@")
        if report:
            msg["In-Reply-To"] = ref
        title = "Completion report" if report else "Immediate action required"
        msg["Subject"] = f"[Demo] {dept} | {title} | {d['area']} | {d['name']}"
        lines = [
            f"Simulation only · Incident {task}",
            d["area"] + " · " + d["name"],
            "",
            d["check"] if report else request,
            "",
        ]
        for n, step in enumerate(d["plan"], 1):
            if step["agent"] == owner:
                lines.append(f"Step {n} · {step['label']}")
                if not report and step["reason"]:
                    lines.append(step["reason"])
        lines.extend(["", "Before → verified" if report else "Initial readings"])
        for key in keys:
            line = f"{key} · {d['before'][key]}"
            if report:
                line += f" → {d['current'][key]}"
            lines.append(line)
        if not report and mode != "auto":
            base = task_origin() if mode == "smtp" else local_origin()
            lines.extend(
                [
                    "",
                    "Private task link · accept, start work and submit your completion report",
                    base + "/department.html#" + token,
                ]
            )
        msg.set_content("\n".join(lines))
        db.execute(
            "INSERT OR IGNORE INTO demo_mail VALUES(?,?,?,?,?)",
            (
                task,
                dept,
                int(report),
                math.ceil(when.timestamp()) if report else int(when.timestamp()),
                msg.as_string(),
            ),
        )


def mailbox(db, task):
    from email import message_from_string
    from email.policy import default

    result = []
    for r in db.execute(
        "SELECT * FROM demo_mail WHERE exercise=? AND available<=unixepoch() ORDER BY available,department",
        (task,),
    ):
        msg = message_from_string(r["message"], policy=default)
        result.append(
            {
                "department": r["department"],
                "report": bool(r["report"]),
                "subject": str(msg["Subject"]),
                "from": str(msg["From"]),
                "to": str(msg["To"]),
                "body": msg.get_content(),
                "time": r["available"],
                "eml": r["message"],
            }
        )
    return result


from . import savings


def analyze(k, repair_hours=4, rates=None):
    r = rates or savings.Rates()
    name, i, node, bar, loss, pct, traffic, reports, action = CASES[k]
    pop = POP[i]
    demand = round(pop * 0.135 * (1.4 if k == 5 else 1))
    severity = min(
        100,
        round(
            abs(100 - pct) * 0.45
            + loss * 0.23
            + traffic * 0.3
            + reports * 0.6
            + pop / 1200
        ),
    )
    impact = simulate_impact(node, AREAS[i], "09:00")
    best = find_best_window(node, AREAS[i]).best_window
    hourly = (
        loss * 3.6 * r.water_rs_m3
        + abs(pct - 100) * pop * r.supply_rs_person_point_hour
        + traffic * r.traffic_rs_point_hour
        + reports * r.complaint_rs_hour
    )

    def damage_rs(model):
        return int(model.total_severity * r.severity_rs_point + .5)

    options = []
    for window, hours, model, cost in [
        ("Immediate", repair_hours, impact, r.immediate_rs),
        ("Off peak · " + best.time, repair_hours + 6, best, r.off_peak_rs),
    ]:
        damage = round(
            damage_rs(model) * r.residual_fraction + hours * hourly
        )
        options.append(
            {
                "window": window,
                "hours": hours,
                "damage": damage,
                "cost": cost,
                "total": cost + damage,
                "eligible": hours <= repair_hours,
            }
        )
    pick = min((o for o in options if o["eligible"]), key=lambda o: o["total"])
    baseline = round(
        damage_rs(impact) + r.baseline_hours * hourly
    )
    before = {
        "Pressure (bar)": bar,
        "Loss (L/s)": loss,
        "Supply (m³/day)": round(demand * pct / 100),
        "Traffic (%)": traffic,
        "Open reports": reports,
    }
    diagnostics = [
        f"Water · {bar} bar, {loss} L/s loss. Delivery at {pct}% of demand.",
        f"Traffic · {traffic}% congestion. "
        + ("Protect emergency access." if traffic >= 70 else "Keep one lane open."),
        f"Civic · {reports} reports across {pop:,} potentially affected residents.",
    ]
    return {
        "cause": [
            "A sudden pressure collapse coincides with high loss.",
            "Sustained loss and low pressure suggest a leaking joint.",
            "A restricted feeder may be limiting residential supply.",
            "The inlet appears to be overfeeding the zone.",
            "Pump outage has stopped delivery.",
            "Peak demand exceeds the normal allocation.",
            "Planned excavation occupies a traffic lane.",
            "Repair work is restricting road capacity.",
            "A localized service issue may explain the clustered reports.",
            "Main failure is disrupting supply and emergency access.",
        ][k],
        "diagnostics": diagnostics,
        "name": name,
        "area": AREAS[i],
        "zone": i,
        "population": pop,
        "demand": demand,
        "severity": severity,
        "health": 100 - round(severity * pop / sum(POP)),
        "effects": [e.model_dump() for e in impact.effects],
        "action": action,
        "options": options,
        "pick": pick,
        "before": before,
        "current": before.copy(),
        "history": [],
        "baseline": baseline,
        "savings": baseline - pick["total"],
        "supply": classify(before["Supply (m³/day)"], demand),
        "priority": round(severity * pop / 100),
        "response": "Critical"
        if severity >= 75 or bar < 1.5
        else "High"
        if severity * pop > 300000
        else "Routine",
    }


PRESSURE, LOSS, SUPPLY, ROAD, REPORTS = (
    "Pressure (bar)",
    "Loss (L/s)",
    "Supply (m³/day)",
    "Traffic (%)",
    "Open reports",
)
REPAIRS = [
    "Replace burst section",
    "Seal leaking joint",
    "Clear feeder restriction",
    "Regulate inlet",
    "Restart pump",
    "Balance peak demand",
    "Complete excavation",
    "Reopen repair lane",
    "Correct local service fault",
    "Restore failed main",
]
OWNERS = {
    "access": "traffic",
    "supply": "water",
    "notify": "civic-complaints",
    "restore": "water",
    "verify": "coordinator",
}


def choices(k):
    return {
        "access": ["Divert traffic", "Protect one lane"],
        "supply": ["Redistribute surplus", "Reduce inflow"]
        if k == 3
        else ["Route reserve supply", "Deploy tankers"],
        "notify": ["Group reports", "Contact residents"],
        "restore": [REPAIRS[k] + " in stages", REPAIRS[k] + " in one pass"],
        "verify": ["Verify service and close reports"],
    }


def apply_step(d, current, step):
    # Synthetic exercise coefficients. No device commands or observed readings.
    m = current.copy()
    kind, staged = step["kind"], step["option"] == 0
    if kind == "access":
        m[ROAD] = 30 + round((m[ROAD] - 30) * (0.32 if staged else 0.56))
    elif kind == "supply":
        m[SUPPLY] += round((d["demand"] - m[SUPPLY]) * (0.65 if staged else 0.4))
        m[PRESSURE] = round(
            m[PRESSURE] + (4 - m[PRESSURE]) * (0.45 if staged else 0.25), 2
        )
        if not staged and m[SUPPLY] < d["demand"]:
            m[ROAD] += 4
    elif kind == "notify":
        m[REPORTS] = math.ceil(m[REPORTS] * (0.55 if staged else 0.35))
    elif kind == "isolate":
        m[LOSS] = 0
        m[SUPPLY] = round(m[SUPPLY] * 0.9)
        m[PRESSURE] = round(m[PRESSURE] * 0.85, 2)
    elif kind == "restore":
        m[SUPPLY] = d["demand"]
        m[PRESSURE] = round(4 + (m[PRESSURE] - 4) * (0.08 if staged else 0.14), 2)
        m[ROAD] = 30 + round((m[ROAD] - 30) * (0.2 if staged else 0.4))
    elif (
        kind == "verify"
        and 2 <= m[PRESSURE] <= 5
        and not m[LOSS]
        and m[SUPPLY] == d["demand"]
        and m[ROAD] < 70
    ):
        m[REPORTS] = 0
    return m


def burden(d, m):
    return (
        abs(4 - m[PRESSURE]) * 100
        + m[LOSS] * 43.2
        + abs(m[SUPPLY] - d["demand"]) * 0.3
        + max(0, m[ROAD] - 30) * 12
        + m[REPORTS] * 45
    )


def advance(d):
    index = len(d["history"])
    step = d["plan"][index]
    m = d["current"] = apply_step(d, d["current"], step)
    ratio = burden(d, m) / burden(d, d["before"])
    d["supply"] = classify(m[SUPPLY], d["demand"])
    d["severity"] = min(100, round(d["initialSeverity"] * ratio))
    d["health"] = 100 - round(d["severity"] * d["population"] / sum(POP))
    for e, base in zip(d["effects"], d["initialEffects"], strict=True):
        e["severity"] = round(min(100, base * ratio), 1)
    d["remainingRisk"] = round(d["baseline"] * ratio)
    d["history"].append(
        {
            "metrics": m,
            "risk": d["remainingRisk"],
            "time": datetime.now(UTC).isoformat(),
        }
    )
    if step["kind"] != "verify":
        return "Executing"
    stable = (
        m[REPORTS] == 0
        and 2 <= m[PRESSURE] <= 5
        and not m[LOSS]
        and m[SUPPLY] == d["demand"]
        and m[ROAD] < 70
    )
    d["check"] = (
        "Simulated checks passed · service restored and access clear"
        if stable
        else "Checks failed · reset and reassess"
    )
    return "Resolved" if stable else "Failed"


def build_plan(d, proposals, order, explanation):
    if (
        not isinstance(order, list)
        or len(order) != 3
        or any(k not in order for k in ("access", "supply", "notify"))
    ):
        raise ValueError()
    plan = [proposals[k] for k in order]
    if d["before"][LOSS]:
        plan.append(
            {
                "kind": "isolate",
                "agent": "water",
                "option": 0,
                "label": "Isolate damaged section",
                "reason": "Protect backup delivery and emergency access before stopping the leak.",
            }
        )
    plan.extend([proposals["restore"], proposals["verify"]])
    m = d["before"]
    for step in plan:
        m = apply_step(d, m, step)
    d.update(
        plan=plan,
        action=explanation,
        after=m,
        initialSeverity=d["severity"],
        initialEffects=[e["severity"] for e in d["effects"]],
    )


def investigate(app, task, d, k):
    log = app.state.ledger

    def finish(state, success=False):
        with log.connect() as db:
            db.execute(
                "UPDATE exercises SET agent=?,phase=?,details=? WHERE id=? AND phase='Planning'",
                (state, "Review" if success else "Failed", json.dumps(d), task),
            )
            db.execute(
                "UPDATE tasks SET status=?,finished_at=CURRENT_TIMESTAMP WHERE id=? AND status='running'",
                ("completed" if success else "failed", task),
            )

    if not app.state.gemini or paused(log):
        finish("Gemini unavailable · reset to retry or choose offline mode")
        return
    tid = task
    evidence = {}
    options = choices(k)

    def sentence(value):
        if not isinstance(value, str) or not 8 <= len(value.strip()) <= 500:
            raise ValueError()
        return value.strip()

    def parse(raw):
        value = json.loads(raw)
        if not isinstance(value, dict) or value.get("window") != d["pick"]["window"]:
            raise ValueError()
        evidence["verify"] = {
            "kind": "verify",
            "option": 0,
            "label": options["verify"][0],
            "agent": "coordinator",
            "reason": sentence(value.get("verify")),
        }
        build_plan(d, evidence, value.get("order"), sentence(value.get("explanation")))
        return True

    try:
        snapshot = SimpleNamespace(area=d["area"], objective=d["name"])

        def specialist(agent, name):
            allowed = {
                key: opts for key, opts in options.items() if OWNERS[key] == agent
            }

            def validate(raw):
                result = json.loads(raw)
                if not isinstance(result, dict) or not result:
                    raise ValueError()
                proposals = {}
                for key, opts in allowed.items():
                    obj = result.get(key)
                    if not isinstance(obj, dict) or obj.get("action") not in opts:
                        raise ValueError()
                    label = obj["action"]
                    proposals[key] = {
                        "kind": key,
                        "agent": agent,
                        "label": label,
                        "option": opts.index(label),
                        "reason": sentence(obj.get("proposal")),
                    }
                return proposals

            evidence.update(
                run_agent(
                    app.state.gemini.models,
                    log,
                    tid,
                    snapshot,
                    agent,
                    Tool(
                        name,
                        "Assess simulated measurements and response options",
                        lambda _: {
                            "signals": d["before"],
                            "demand": d["demand"],
                            "cause": d["cause"],
                            "options": allowed,
                        },
                    ),
                    'For EVERY key in options choose one exact action string. Return a JSON object keyed by those keys. Each value must be {"action":"exact choice","proposal":"one concise sentence describing how and why for this incident"}. Use plain English, no markdown, at most 22 words per proposal. Add a practical reason instead of repeating the action label. No invented locations. Simulation only. Output structure: '
                    + json.dumps(
                        {
                            key: {
                                "action": "copy one exact option",
                                "proposal": "your sentence",
                            }
                            for key in allowed
                        }
                    ),
                    validate,
                    context={"upstream": evidence},
                )
            )

        for agent, tool in [
            ("water", "inspect_main"),
            ("traffic", "inspect_access"),
            ("civic-complaints", "inspect_reports"),
        ]:
            specialist(agent, tool)
        tools = [
            Tool(
                "read_signals",
                "Read simulated incident observations",
                lambda _: d["before"],
            ),
            Tool(
                "predict_cascade",
                "Check affected services",
                lambda _: {"effects": d["effects"], "population": d["population"]},
            ),
            Tool(
                "compare_repair",
                "Evaluate permitted options",
                lambda _: {"options": d["options"], "best": d["pick"]},
            ),
        ]
        run_agent(
            app.state.gemini.models,
            log,
            tid,
            SimpleNamespace(area=d["area"], objective=d["name"]),
            "coordinator",
            tools,
            'Check conflicts and prioritize the three preparation actions to minimize harm. Isolation for active leaks, restore and verify follow automatically. Return JSON {"window":"copy best.window exactly","order":["access","supply","notify"],"explanation":"one short sentence explaining your order and tradeoffs","verify":"one sentence on checks before closing reports"}. Reorder the three keys as needed. Write plain English with no markdown. Explain what the first step protects and why it comes first in at most 30 words. Synthetic only.',
            parse,
            context={"findings": evidence},
        )
        finish("Gemini response plan", True)
    except Exception:  # noqa: BLE001 — redact provider failures at the background task boundary
        logging.getLogger(__name__).warning("Demo review incomplete for %s", task)
        finish("Gemini plan incomplete · reset to retry")


class Trigger(Record):
    kind: int = Field(ge=0, lt=len(CASES))
    gemini: bool = False
    clock: Literal["accelerated", "elapsed"] = "accelerated"
    hours: int = Field(default=4, ge=1, le=24)
    start: str | None = Field(default=None, pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")


def local_origin():
    port = os.getenv("CASCADE_PORT") or "5173"
    return f"http://127.0.0.1:{port}"


def task_origin():
    return os.getenv("CASCADE_PUBLIC_URL", "").strip().rstrip("/") or local_origin()


def email_departments(details):
    if details["name"] in ("Residential shortage", "Excess supply", "Pump failure", "Demand surge"):
        return ["Water"]
    if details["name"] == "Repair congestion":
        return ["Traffic"]
    return ["Traffic", "Water"]


def smtp_ready(details):
    return bool(
        os.getenv("SMTP_USER")
        and os.getenv("SMTP_PASSWORD")
        and all(os.getenv(d.upper() + "_EMAIL") for d in email_departments(details))
        and (task_origin() == local_origin() or task_origin().startswith("https://"))
    )


def send_notices(log, task):
    for dept in ("Traffic", "Water"):
        with log.connect() as db:
            row = db.execute(
                "SELECT message FROM demo_mail JOIN exercises ON id=exercise WHERE exercise=? AND department=? AND report=0 AND phase='Executing'",
                (task, dept),
            ).fetchone()
        if not row:
            continue
        try:
            user = os.environ["SMTP_USER"]
            with smtplib.SMTP_SSL(
                os.getenv("SMTP_HOST") or "smtp.gmail.com",
                465,
                context=ssl.create_default_context(),
                timeout=15,
            ) as smtp:
                smtp.login(user, os.environ["SMTP_PASSWORD"])
                smtp.sendmail(
                    user, os.environ[dept.upper() + "_EMAIL"], row[0].encode()
                )
        except (OSError, smtplib.SMTPException):
            with log.connect() as db:
                db.execute(
                    "UPDATE dispatch SET error='Email failed. Check SMTP and restart the exercise.' WHERE exercise=? AND department=?",
                    (task, dept),
                )
        else:
            with log.connect() as db:
                db.execute(
                    "UPDATE dispatch SET sent=unixepoch() WHERE exercise=? AND department=?",
                    (task, dept),
                )


class JobUpdate(Record):
    token: str = Field(min_length=40, max_length=64)
    action: Literal["view", "accepted", "started", "completed"] = "view"
    summary: str = Field(default="", max_length=1500)


def mount(app, official, write, review):
    @app.get("/citizen-updates")
    def citizen_updates(area: str):
        with app.state.ledger.connect() as db:
            return [
                r[0]
                for r in db.execute(
                    "SELECT json_extract(details,'$.broadcast.text') FROM exercises WHERE json_extract(details,'$.broadcast.text') IS NOT NULL AND json_extract(details,'$.area')=? ORDER BY rowid DESC LIMIT 5",
                    (area,),
                )
            ]

    @app.post("/department-task")
    def department_task(x: JobUpdate):
        with app.state.ledger.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            job = db.execute(
                "SELECT dispatch.*,details FROM dispatch JOIN exercises ON exercise=id WHERE token=? AND phase='Executing' AND sent IS NOT NULL",
                (x.token,),
            ).fetchone()
            if not job:
                raise HTTPException(404, "Task unavailable or closed")
            d = json.loads(job["details"])
            if d.get("dispatch") not in ("manual", "smtp"):
                raise HTTPException(404, "Task unavailable")
            steps = [
                (i, s)
                for i, s in enumerate(d["plan"])
                if s["agent"] == job["department"].lower()
            ]
            ready = all(i < len(d["history"]) for i, _ in steps)
            states = ["accepted", "started", "completed"]
            expected = next((key for key in states if not job[key]), None)
            if x.action != "view":
                if x.action != expected or (
                    expected == "completed"
                    and (not ready or len(x.summary.strip()) < 5)
                ):
                    raise HTTPException(
                        409,
                        "Wait for assigned steps and enter a report before completion.",
                    )
                column = {
                    "accepted": "accepted",
                    "started": "started",
                    "completed": "completed",
                }[expected]
                db.execute(
                    f"UPDATE dispatch SET {column}=unixepoch(),summary=? WHERE token=?",
                    (x.summary.strip() if expected == "completed" else None, x.token),
                )
                expected = next(
                    (
                        key
                        for key in states
                        if states.index(key) > states.index(x.action)
                    ),
                    None,
                )
            return {
                "title": job["department"] + " · " + d["area"] + " · " + d["name"],
                "steps": [s["label"] + " · " + s["reason"] for _, s in steps],
                "next": expected,
                "ready": ready,
            }

    @app.get("/incident-history", dependencies=[Depends(official)])
    def incident_history():
        with app.state.ledger.connect() as db:
            return [
                dict(row)
                for row in db.execute("""
                SELECT id,created,kind,phase,agent,
                  json_extract(details,'$.name') AS name,
                  json_extract(details,'$.area') AS area,
                  CASE WHEN phase='Reset' AND json_extract(details,'$.check') LIKE 'Simulated %passed%'
                    THEN 'Resolved' ELSE phase END AS status
                FROM exercises ORDER BY rowid DESC
            """)
            ]

    @app.get("/incident-history/{task}", dependencies=[Depends(official)])
    def incident_detail(task: str):
        with app.state.ledger.connect() as db:
            db.execute("BEGIN")
            row = db.execute("SELECT * FROM exercises WHERE id=?", (task,)).fetchone()
            if not row:
                raise HTTPException(404, "Incident not found")

            def rows(query):
                return [dict(r) for r in db.execute(query, (task,))]

            mail = []
            for m in mailbox(db, task):
                # Never expose department capability URLs in the archive.
                mail.append(
                    {
                        "department": m["department"],
                        "report": m["report"],
                        "time": m["time"],
                        "subject": m["subject"],
                        "body": m["body"].split("Private task link")[0].strip(),
                    }
                )
            return {
                **row,
                "details": json.loads(row["details"]),
                "mail": mail,
                "events": rows(
                    "SELECT phase,actor,at FROM exercise_events WHERE exercise=? ORDER BY rowid"
                ),
                "jobs": rows(
                    "SELECT department,approved,sent,accepted,started,completed,summary,error FROM dispatch WHERE exercise=? ORDER BY department"
                ),
                "traces": rows(
                    "SELECT c.agent,t.name,t.created_at FROM calls c JOIN tools t ON c.id=t.call_id WHERE c.task_id=? ORDER BY t.id"
                ),
            }

    @app.get("/twin", dependencies=[Depends(official)])
    def read():
        with app.state.ledger.connect() as db:
            row = db.execute(
                "SELECT * FROM exercises WHERE phase!='Reset' ORDER BY rowid DESC LIMIT 1"
            ).fetchone()
            history = [
                dict(r)
                for r in db.execute(
                    "SELECT id,created,automatic,period FROM distribution ORDER BY id DESC LIMIT 120"
                )
            ]
            observed = [
                json.loads(r[0]) for r in db.execute("SELECT status FROM monitor")
            ]
            traces = (
                [
                    dict(r)
                    for r in db.execute(
                        "SELECT c.agent,t.name,t.created_at from calls c join tools t on c.id=t.call_id where c.task_id=? ORDER BY t.id",
                        (row["id"],),
                    )
                ]
                if row
                else []
            )
            return {
                "efficiency": json.loads(
                    db.execute(
                        "SELECT body FROM distribution ORDER BY id DESC LIMIT 1"
                    ).fetchone()[0]
                )["efficiency"],
                "cases": [c[0] for c in CASES],
                "areas": AREAS,
                "population": POP,
                "incident": {
                    **row,
                    "traces": traces,
                    "jobs": [
                        dict(j)
                        for j in db.execute(
                            "SELECT department,approved,sent,accepted,started,completed,summary,error FROM dispatch WHERE exercise=? ORDER BY department",
                            (row["id"],),
                        )
                    ],
                    "smtpReady": smtp_ready(json.loads(row["details"])),
                    "emailDepartments": email_departments(json.loads(row["details"])),
                    "serverTime": int(datetime.now(UTC).timestamp()),
                    "mail": []
                    if json.loads(row["details"]).get("dispatch") == "smtp"
                    else mailbox(db, row["id"]),
                    "details": json.loads(row["details"]),
                }
                if row
                else None,
                "reports": history,
                "observed": sorted(observed, key=lambda o: -o.get("priority", 0)),
                "alerts": [
                    dict(r)
                    for r in db.execute(
                        "SELECT * FROM sensor_events ORDER BY id DESC LIMIT 20"
                    )
                ],
            }

    @app.post("/twin")
    def trigger(x: Trigger, bg: BackgroundTasks, user: Annotated[dict, Depends(write)]):
        log = app.state.ledger
        throttle(log, "demo", 40)
        if x.gemini:
            throttle(log, "demo-gemini", 4)
        task = str(uuid4())
        accelerated = x.clock == "accelerated"
        review = 480 + secrets.randbelow(841) if accelerated else 900
        duration = (
            x.hours * (2700 + secrets.randbelow(1801))
            if accelerated
            else x.hours * 3600
        )
        rates, meta = savings.snapshot(log)
        d = analyze(x.kind, round(duration / 3600, 2), rates)
        d["pricing"] = {**meta, "rates": rates.model_dump()}
        now = datetime.now(UTC)
        start = now
        if x.clock == "accelerated" and x.start:
            hour, minute = map(int, x.start.split(":"))
            offset = timedelta(hours=5, minutes=30)
            start = (now + offset).replace(
                hour=hour, minute=minute, second=0, microsecond=0
            ) - offset
        d["schedule"] = {
            "mode": x.clock,
            "start": int(start.timestamp()),
            "duration": duration,
            "review": review,
            "planAt": int(start.timestamp()) + review // 2 if accelerated else None,
            "reviewDue": int(start.timestamp()) + review,
        }
        fallback = d.pop("action")
        if not x.gemini:
            build_plan(
                d,
                {
                    key: {
                        "kind": key,
                        "agent": OWNERS[key],
                        "label": opts[0],
                        "option": 0,
                        "reason": "",
                    }
                    for key, opts in choices(x.kind).items()
                },
                ["access", "supply", "notify"],
                fallback,
            )
        with log.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute(
                "SELECT 1 FROM exercises WHERE phase NOT IN ('Reset','Resolved')"
            ).fetchone():
                raise HTTPException(409, "Reset the current exercise first")
            db.execute(
                "UPDATE exercises SET phase='Reset',reviewer=NULL WHERE phase='Resolved'"
            )
            db.execute(
                "INSERT INTO exercises(id,kind,phase,details,agent,actor) VALUES(?,?,?,?,?,?)",
                (
                    task,
                    x.kind,
                    "Planning" if x.gemini else "Review",
                    json.dumps(d),
                    "Gemini agents are drafting your plan…"
                    if x.gemini
                    else "Automated rules · Gemini off",
                    user["user"],
                ),
            )
            if x.gemini:
                db.execute("INSERT INTO tasks(id,status) VALUES(?,'running')", (task,))
                bg.add_task(investigate, app, task, d, x.kind)
        return {"id": task}

    @app.post("/twin/{task}/{action}")
    def transition(
        task: str,
        action: Literal["approve", "reset"],
        bg: BackgroundTasks,
        user: Annotated[dict, Depends(review)],
        mode: Literal["auto", "manual", "smtp"] = "auto",
    ):
        with app.state.ledger.connect() as db:
            if not db.execute(
                "UPDATE exercises SET phase=?,reviewer=? WHERE id=? AND phase!='Reset' AND (?='reset' OR (phase='Review' AND json_array_length(details,'$.plan')>0))",
                (
                    "Executing" if action == "approve" else "Reset",
                    user["user"],
                    task,
                    action,
                ),
            ).rowcount:
                raise HTTPException(409, "Exercise changed")
            if action == "approve":
                record = db.execute(
                    "SELECT details FROM exercises WHERE id=?", (task,)
                ).fetchone()
                if mode == "smtp" and not smtp_ready(json.loads(record[0])):
                    raise HTTPException(
                        409,
                        "Check SMTP credentials, department addresses and any optional HTTPS override",
                    )
                details = json.loads(record[0])
                details["dispatch"] = mode
                if schedule := details.get("schedule"):
                    accelerated = schedule["mode"] == "accelerated"
                    now = int(datetime.now(UTC).timestamp())
                    if not accelerated and now < schedule["reviewDue"]:
                        raise HTTPException(
                            409, "The 15-minute review period is still running"
                        )
                    approved = schedule["reviewDue"] if accelerated else now
                    duration = schedule["duration"]
                    # Allocate each phase a share of a single persisted repair budget.
                    weights = {
                        "access": 9,
                        "notify": 5,
                        "supply": 13,
                        "isolate": 17,
                        "restore": 52,
                        "verify": 4,
                    }
                    parts = [
                        weights[step["kind"]]
                        * (80 + secrets.randbelow(41) if accelerated else 100)
                        for step in details["plan"]
                    ]
                    times = [
                        approved + round(duration * sum(parts[:n]) / sum(parts))
                        for n in range(1, len(parts) + 1)
                    ]
                    schedule.update(
                        approved=approved, finish=approved + duration, steps=times
                    )
                db.execute(
                    "UPDATE exercises SET details=? WHERE id=?",
                    (json.dumps(details), task),
                )
                deliver_mail(db, task, details)
                if mode == "smtp":
                    bg.add_task(send_notices, app.state.ledger, task)
            if action == "reset":
                db.execute(
                    "UPDATE tasks SET status='cancelled' WHERE id=? AND status='running'",
                    (task,),
                )
        return {"action": action}

    @app.get("/distribution/{key}", dependencies=[Depends(official)])
    def get_report(key: int):
        with app.state.ledger.connect() as db:
            row = db.execute(
                "SELECT body FROM distribution WHERE id=?", (key,)
            ).fetchone()
            if not row:
                raise HTTPException(404, "Report not found")
            data = json.loads(row[0])
            # Preserve the original stored snapshot, including its historical district labels.
            for i, zone in enumerate(data["rows"]):
                if zone["name"] != AREAS[i]:
                    if data.get("recommendations"):
                        data["recommendations"][i] = data["recommendations"][i].replace(
                            zone["name"], AREAS[i], 1
                        )
                    zone["name"] = AREAS[i]
            return data

    @app.post("/distribution", dependencies=[Depends(write)])
    def generate():
        throttle(app.state.ledger, "report", 12)
        with app.state.ledger.connect() as db:
            save_report(db, datetime.now(UTC).date() - timedelta(days=1), 0)
        return {"generated": True}
