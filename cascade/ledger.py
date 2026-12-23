"""Persist each model turn immediately, including turns in failed tasks."""

import json
import sqlite3
from contextlib import closing, contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from google.genai import types

from .controls import SCHEMA
from .planning import Plan
from .simulation import find_best_window, simulate_impact

FLASH = "gemini-3.5-flash-lite"
PRO = "gemini-3.8-flash"


def project_action(plan: Plan):
    """Estimate one disruption separately from multi-service harm points."""
    for action in ("repair", "reroute", "field_visit"):
        step = next((s for s in plan.combined_plan if s.action == action), None)
        if not step:
            continue
        # The example city runs on India Standard Time.
        time = datetime.now(timezone(timedelta(hours=5, minutes=30))).strftime("%H:%M")
        baseline = simulate_impact(action, plan.area, time)
        proposed = (
            find_best_window(action, plan.area).best_window
            if step.window == "next_off_peak"
            else baseline
        )
        return {
            "action": action,
            "baseline": baseline.model_dump(),
            "scheduled": proposed.model_dump(),
        }


class Ledger:
    def __init__(self, path: Path):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS tasks (
                    id TEXT PRIMARY KEY, started_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    finished_at TEXT, status TEXT NOT NULL, result TEXT, error TEXT
                );
                CREATE TABLE IF NOT EXISTS dam_tasks(task_id TEXT PRIMARY KEY REFERENCES tasks(id), cycle TEXT);
                CREATE TABLE IF NOT EXISTS water_runs (
                    task_id TEXT PRIMARY KEY REFERENCES tasks(id), event TEXT UNIQUE, payload TEXT, evidence TEXT, messages TEXT, allowed INTEGER DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS incidents (
                    segment TEXT PRIMARY KEY, incident TEXT, opened TEXT, updated TEXT, state TEXT, task_id TEXT REFERENCES tasks(id)
                );
                CREATE TABLE IF NOT EXISTS task_stage (
                    task_id TEXT PRIMARY KEY REFERENCES tasks(id), agent TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS decisions (
                    task_id TEXT PRIMARY KEY REFERENCES tasks(id), decision TEXT NOT NULL,
                    note TEXT NOT NULL, decided_at TEXT DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS reviewers (
                    task_id TEXT PRIMARY KEY REFERENCES decisions(task_id), officer_session TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS snapshots (
                    task_id TEXT PRIMARY KEY REFERENCES tasks(id), cluster_id INTEGER,
                    snapshot TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS projections (
                    task_id TEXT PRIMARY KEY REFERENCES tasks(id), projection TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS fallbacks (
                    task_id TEXT REFERENCES tasks(id), agent TEXT, from_model TEXT,
                    to_model TEXT, status INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS calls (
                    id INTEGER PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id),
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP, agent TEXT NOT NULL,
                    requested_model TEXT NOT NULL, returned_model TEXT
                );
                CREATE INDEX IF NOT EXISTS calls_task ON calls(task_id, agent);
                CREATE TABLE IF NOT EXISTS tools (
                    id INTEGER PRIMARY KEY, call_id INTEGER NOT NULL REFERENCES calls(id),
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    name TEXT NOT NULL, arguments TEXT NOT NULL, response TEXT NOT NULL
                );
            """)

            db.execute("""CREATE TABLE IF NOT EXISTS plan_mail(
                task_id TEXT REFERENCES tasks(id), department TEXT, subject TEXT, body TEXT,
                status TEXT DEFAULT 'queued', updated TEXT DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY(task_id,department))""")
            db.executescript(SCHEMA)
            from .twin import SCHEMA as demo_schema

            db.executescript(demo_schema)

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.path, timeout=10)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys = ON")
            with db:
                yield db

    def claim(self, snapshot, cluster_id, key, fingerprint):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            if key:
                row = db.execute(
                    "SELECT * FROM request_keys WHERE key=?", (key,)
                ).fetchone()
                if row:
                    return row["task_id"], row["payload"]
            task = str(uuid4())
            db.execute("INSERT INTO tasks(id,status) VALUES(?,'running')", (task,))
            db.execute(
                "INSERT INTO snapshots VALUES(?,?,?)",
                (task, cluster_id, snapshot.model_dump_json()),
            )
            if key:
                db.execute(
                    "INSERT INTO request_keys VALUES(?,?,?)", (key, fingerprint, task)
                )
            return task, None

    def stage(self, task_id, agent):
        with self.connect() as db:
            db.execute(
                "INSERT OR REPLACE INTO task_stage VALUES (?,?)", (task_id, agent)
            )

    def downgrade(self, task_id, agent, requested, fallback, status):
        with self.connect() as db:
            db.execute(
                "INSERT INTO fallbacks(task_id, agent, from_model, to_model, status) VALUES(?,?,?,?,?)",
                (task_id, agent, requested, fallback, status),
            )

    def decide(self, task_id, decision, note, actor):
        with self.connect() as db:
            if decision == "approve":
                row = db.execute(
                    "SELECT snapshot, result FROM snapshots JOIN tasks ON tasks.id=snapshots.task_id "
                    "WHERE task_id=? AND cluster_id IS NOT NULL AND status='completed'",
                    (task_id,),
                ).fetchone()
                if row:
                    clusters = json.loads(row["snapshot"])["clusters"]
                    steps = json.loads(row["result"])["combined_plan"]
                    if clusters and all(c["category"].casefold() == "traffic" for c in clusters) and any(
                        step["agent"] == "water" for step in steps
                    ):
                        return False
            changed = (
                db.execute(
                    """INSERT OR IGNORE INTO decisions(task_id, decision, note)
              SELECT id, ?, ? FROM tasks WHERE id=? AND status='completed' AND id NOT IN (SELECT task_id FROM dam_tasks) AND id NOT IN (SELECT id FROM exercises) AND id NOT IN (SELECT task_id FROM interventions) AND id NOT IN (SELECT task_id FROM water_runs WHERE (allowed=0 OR datetime(json_extract(payload,'$.observed_at'))<datetime('now','-1 hour')) AND ?='approve')""",
                    (decision, note, task_id, decision),
                ).rowcount
                == 1
            )

            if changed:
                db.execute("INSERT INTO reviewers VALUES(?,?)", (task_id, actor))
                if decision == "approve":
                    from .plan_mail import enqueue
                    enqueue(db, task_id)
            return changed

    def public_plan(self, cluster_id):
        with self.connect() as db:
            row = db.execute(
                """SELECT t.result FROM tasks t
                JOIN snapshots s ON t.id=s.task_id JOIN decisions d ON t.id=d.task_id
                WHERE t.status='completed' AND s.cluster_id=? AND d.decision='approve' ORDER BY d.rowid DESC LIMIT 1""",
                (cluster_id,),
            ).fetchone()
        if row:
            plan = json.loads(row["result"])
            return {
                "combined_plan": plan["combined_plan"],
                "explanation": plan["explanation"],
            }
        return None

    def tasks(self, task_id=None, limit=100, offset=0):
        sql = """SELECT t.*, coalesce(i.action,d.decision) decision, d.note, d.decided_at, s.cluster_id, s.snapshot, p.projection, stage.agent AS last_agent,
                 (SELECT group_concat(department || ' · ' || status || ' · ' || updated || ' UTC', ' / ') FROM plan_mail WHERE task_id=t.id) mail_status
                 FROM tasks t LEFT JOIN interventions i ON i.task_id=t.id LEFT JOIN task_stage stage ON stage.task_id=t.id LEFT JOIN decisions d ON t.id=d.task_id
                 LEFT JOIN projections p ON t.id=p.task_id LEFT JOIN snapshots s ON t.id=s.task_id"""
        params = []
        if task_id:
            sql += " WHERE t.id=?"
            params.append(task_id)
        else:
            sql += " WHERE t.id NOT IN (SELECT task_id FROM dam_tasks) AND t.id NOT IN (SELECT task_id FROM water_runs) AND t.id NOT IN (SELECT id FROM exercises)"
        with self.connect() as db:
            rows = db.execute(
                sql + " ORDER BY t.rowid DESC LIMIT ? OFFSET ?",
                [*params, limit, offset],
            ).fetchall()
        from .plan_mail import recipients
        return [
            {
                **row,
                "email_departments": [
                    name.title() for name in recipients(json.loads(row["snapshot"]), json.loads(row["result"]))
                ] if row["snapshot"] and row["result"] else [],
                "result": json.loads(row["result"] or "null"),
                "snapshot": json.loads(row["snapshot"] or "null"),
                "projection": json.loads(row["projection"] or "null"),
            }
            for row in rows
        ]

    def finish(
        self, task_id: str, *, result: Plan | None = None, error: str | None = None
    ):
        with self.connect() as db:
            if result:
                projection = project_action(result)
                if projection:
                    db.execute(
                        "INSERT INTO projections VALUES (?,?)",
                        (task_id, json.dumps(projection)),
                    )
            db.execute(
                """UPDATE tasks SET status=?, result=?, error=?, finished_at=CURRENT_TIMESTAMP
                   WHERE id=? AND status='running'""",
                (
                    "completed" if result else "failed",
                    result.model_dump_json() if result else None,
                    error,
                    task_id,
                ),
            )

    def task(self, task_id: str) -> dict | None:
        return next(iter(self.tasks(task_id)), None)

    def record_call(
        self,
        task_id: str,
        agent: str,
        model: str,
        response: types.GenerateContentResponse,
    ) -> int:
        with self.connect() as db:
            return db.execute(
                "INSERT INTO calls(task_id,agent,requested_model,returned_model) VALUES(?,?,?,?)",
                (task_id, agent, model, response.model_version),
            ).lastrowid

    def activity(self, task=None):
        with self.connect() as db:
            return {
                "events": [
                    dict(r)
                    for r in db.execute(
                        """SELECT c.task_id,c.agent,c.requested_model,t.created_at last_at,t.name,t.arguments,t.response
             FROM tools t JOIN calls c ON c.id=t.call_id WHERE ? IS NULL OR c.task_id=? ORDER BY t.id DESC LIMIT 500""",
                        (task, task),
                    )
                ],
                "fallbacks": [
                    dict(r)
                    for r in db.execute(
                        "SELECT * FROM fallbacks WHERE ? IS NULL OR task_id=? ORDER BY rowid DESC LIMIT 100",
                        (task, task),
                    )
                ],
            }

    def tool(self, call_id: int, name: str, args: dict, response: dict):
        with self.connect() as db:
            db.execute(
                "INSERT INTO tools (call_id, name, arguments, response) VALUES (?, ?, ?, ?)",
                (call_id, name, json.dumps(args), json.dumps(response)),
            )
