"""Approval-scoped department notices. Only configured mailboxes are eligible."""
import json
import os
import smtplib
import ssl
from email.message import EmailMessage


def recipients(snapshot, plan):
    categories = {c["category"].strip().lower() for c in snapshot["clusters"]}
    departments = categories & {"water", "traffic"}
    if snapshot.get("traffic_support"):
        departments.add("traffic")
    if snapshot["water"]["leak"] != "none":
        departments.add("water")
    if not departments:
        for step in plan["combined_plan"]:
            if step["action"] == "reroute":
                departments.add("traffic")
            elif step["action"] in ("inspect", "repair"):
                departments.add("water")
    return sorted(departments)


def enqueue(db, task):
    row = db.execute(
        "SELECT snapshot,result FROM snapshots JOIN tasks ON tasks.id=snapshots.task_id WHERE task_id=?",
        (task,),
    ).fetchone()
    if row:
        snapshot, plan = map(json.loads, row)
        targets = recipients(snapshot, plan)
        area = snapshot["area"]
        details = plan["explanation"]
        instructions = {
            s["agent"]: s["action"].replace("_", " ") + " (" + s["window"].replace("_", " ") + ")"
            for s in plan["combined_plan"]
        }
        prefix = "Approved response"
    else:
        row = db.execute("SELECT payload,evidence FROM water_runs WHERE task_id=?", (task,)).fetchone()
        if not row:
            return
        payload, evidence = map(json.loads, row)
        area = payload["area"]
        targets = ["water"]
        if evidence.get("traffic", {}).get("roads"):
            targets.append("traffic")
        result = evidence["simulate_response"]
        details = "\n".join(result["actions"])
        instructions = {"water": result["recommendation"], "traffic": "Review diversion and emergency access"}
        prefix = "Simulation only - no field action"
    for dept in targets:
        body = (
            f"{prefix}\nDepartment: {dept.title()}\nLocation: {area}\nPlan ID: {task}\n"
            f"Your assignment: {instructions.get(dept, 'Review the approved response')}\n\n"
            f"Approved plan\n{details}\n\nPlease acknowledge receipt and report completion or blockers. "
            "Follow departmental verification and safety procedures."
        )
        db.execute(
            "INSERT INTO plan_mail(task_id,department,subject,body) VALUES(?,?,?,?)",
            (task, dept.title(), f"CASCADE | {prefix} | {dept.title()} | {task[:8]}", body),
        )


def deliver(log):
    with log.connect() as db:
        rows = db.execute("SELECT * FROM plan_mail WHERE status='queued' ORDER BY rowid LIMIT 20").fetchall()
    for row in rows:
        key = (row["task_id"], row["department"])
        with log.connect() as db:
            if not db.execute("UPDATE plan_mail SET status='sending', updated=CURRENT_TIMESTAMP WHERE task_id=? AND department=? AND status='queued'", key).rowcount:
                continue
        status = "failed"
        try:
            user = os.getenv("SMTP_USER")
            secret = os.getenv("SMTP_PASSWORD")
            address = os.getenv(row["department"].upper() + "_EMAIL")
            if not (user and secret and address):
                status = "configuration missing"
            else:
                message = EmailMessage()
                message["From"], message["To"], message["Subject"] = user, address, row["subject"]
                message.set_content(row["body"])
                with smtplib.SMTP_SSL(os.getenv("SMTP_HOST") or "smtp.gmail.com", 465,
                                      context=ssl.create_default_context(), timeout=15) as server:
                    server.login(user, secret)
                    server.send_message(message, from_addr=user, to_addrs=[address])
                    status = "accepted by SMTP"
        except (OSError, ValueError, smtplib.SMTPException):
            pass
        with log.connect() as db:
            db.execute("UPDATE plan_mail SET status=?, updated=CURRENT_TIMESTAMP WHERE task_id=? AND department=?", (status, *key))
