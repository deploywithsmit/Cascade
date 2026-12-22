"""Server-owned access, audit and recommendation lifecycle."""

import json
import os
import secrets
from typing import Annotated, Literal
from uuid import UUID

from fastapi import Depends, HTTPException, Query
from pydantic import Field

from .planning import Record

SCHEMA = """
CREATE TABLE IF NOT EXISTS interventions(task_id TEXT PRIMARY KEY REFERENCES tasks(id),action TEXT,actor TEXT,reason TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS quotas(bucket TEXT,at INTEGER DEFAULT (unixepoch()));
CREATE INDEX IF NOT EXISTS quota_lookup ON quotas(bucket,at);
CREATE TABLE IF NOT EXISTS observations(id TEXT PRIMARY KEY,project TEXT,sensor TEXT,observed TEXT,origin TEXT,data TEXT,received TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS observation_lookup ON observations(project,sensor,observed);
CREATE TABLE IF NOT EXISTS provider_errors(at INTEGER DEFAULT (unixepoch()));
CREATE TABLE IF NOT EXISTS request_keys(key TEXT PRIMARY KEY,payload TEXT,task_id TEXT REFERENCES tasks(id));
"""


def accounts():
    raw = os.getenv("CASCADE_ACCOUNTS")
    if not raw:
        return {
            "local-officer": (
                "officer",
                os.getenv("GOV_PASSCODE") or "CASCADE-GOV-2026",
            )
        }
    users = json.loads(raw)
    out = {}
    for name, entry in users.items():
        role = entry["role"]
        code = entry["passcode"]
        if (
            not name
            or role not in {"operator", "officer", "administrator", "auditor"}
            or len(code) < 12
            or any(code == v[1] for v in out.values())
        ):
            raise ValueError("Invalid account configuration")
        out[name] = (role, code)
    if not out:
        raise ValueError("No accounts")
    return out


def throttle(log, bucket, limit):
    with log.connect() as db:
        db.execute("DELETE FROM quotas WHERE at<=unixepoch()-60")
        if (
            db.execute(
                "SELECT count(*) FROM quotas WHERE bucket=?", (bucket,)
            ).fetchone()[0]
            >= limit
        ):
            raise HTTPException(
                429, "Wait before retrying", headers={"Retry-After": "60"}
            )
        db.execute("INSERT INTO quotas(bucket) VALUES(?)", (bucket,))


def authenticate(log, users, sessions, code, now):
    throttle(log, "login", 30)
    user = next(
        (
            (name, role)
            for name, (role, secret) in users.items()
            if secrets.compare_digest(code.encode(), secret.encode())
        ),
        None,
    )
    if not user:
        raise HTTPException(401, "Invalid control-room passcode.")
    token = secrets.token_urlsafe()
    for key in list(sessions):
        if sessions.get(key, (0,))[0] <= now:
            sessions.pop(key, None)
    sessions[token] = (now + 28800, *user)
    return {"token": token, "user": user[0], "role": user[1]}


def paused(log):
    with log.connect() as db:
        return (
            db.execute(
                "SELECT count(*) FROM provider_errors WHERE at>unixepoch()-60"
            ).fetchone()[0]
            >= 3
        )


def provider_result(log, success):
    with log.connect() as db:
        if success:
            db.execute("DELETE FROM provider_errors")
        else:
            db.execute("DELETE FROM provider_errors WHERE at<=unixepoch()-60")
            db.execute("INSERT INTO provider_errors DEFAULT VALUES")


def expire(log):
    with log.connect() as db:
        db.execute("""INSERT OR IGNORE INTO interventions(task_id,action,actor,reason)
        SELECT t.id,'expired','system','Review window elapsed' FROM tasks t LEFT JOIN water_runs w ON w.task_id=t.id
        LEFT JOIN decisions d ON d.task_id=t.id WHERE d.task_id IS NULL AND t.status='completed'
        AND (t.finished_at<=datetime('now','-1 hour') OR datetime(json_extract(w.payload,'$.observed_at'))<=datetime('now','-1 hour'))""")


class Intervention(Record):
    action: Literal["cancel", "withdraw"]
    reason: str = Field(min_length=1, max_length=500)


def mount_controls(app, official):
    def write(user: Annotated[dict, Depends(official)]):
        if user["role"] == "auditor":
            raise HTTPException(403, "Read only")
        return user

    def review(user: Annotated[dict, Depends(write)]):
        if user["role"] == "operator":
            raise HTTPException(403, "Officer required")
        return user

    @app.post("/tasks/{task_id}/intervention")
    def change(
        task_id: UUID, request: Intervention, user: Annotated[dict, Depends(review)]
    ):
        if request.action == "withdraw" and user["role"] != "administrator":
            raise HTTPException(403, "Administrator required")
        log = app.state.ledger
        expire(log)
        with log.connect() as db:
            key = str(task_id)
            if not db.execute(
                """INSERT OR IGNORE INTO interventions(task_id,action,actor,reason)
                SELECT t.id,?,?,? FROM tasks t LEFT JOIN decisions d ON d.task_id=t.id
                WHERE t.id=? AND ((?='cancel' AND d.decision IS NULL AND t.status IN ('running','completed'))
                OR (?='withdraw' AND d.decision='approve'))""",
                (
                    request.action,
                    user["user"],
                    request.reason,
                    key,
                    request.action,
                    request.action,
                ),
            ).rowcount:
                raise HTTPException(409, "Review state has changed")
            db.execute(
                "UPDATE tasks SET status=?,finished_at=coalesce(finished_at,CURRENT_TIMESTAMP) WHERE id=?",
                ("cancelled" if request.action == "cancel" else "withdrawn", key),
            )
            db.execute("UPDATE water_runs SET allowed=0 WHERE task_id=?", (key,))
        return log.task(key)

    @app.get("/audit", dependencies=[Depends(official)])
    def history(limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0)):
        log = app.state.ledger
        expire(log)
        with log.connect() as db:
            return [
                dict(row)
                for row in db.execute(
                    """SELECT task_id,action,actor,reason,at FROM interventions UNION ALL
             SELECT d.task_id,d.decision,r.officer_session,d.note,d.decided_at FROM decisions d LEFT JOIN reviewers r ON d.task_id=r.task_id ORDER BY at DESC LIMIT ? OFFSET ?""",
                    (limit, offset),
                )
            ]

    return write, review
