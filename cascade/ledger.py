"""Persist each model turn immediately, including turns in failed tasks."""

import json
import sqlite3
from contextlib import closing, contextmanager
from datetime import UTC, date, datetime
from pathlib import Path
from uuid import uuid4

from google.genai import types

from .planning import Plan

FLASH = "gemini-2.5-flash"
PRO = "gemini-2.5-pro"
# Google redirects these aliases. Rates are integer billionths of a USD per token.
# https://ai.google.dev/gemini-api/docs/deprecations
# https://ai.google.dev/gemini-api/docs/pricing
REPLACEMENTS = {FLASH: "gemini-3.5-flash-lite", PRO: "gemini-3.8-flash"}


def rates(model: str, today: date) -> tuple[int, int, int]:
    """Uncached input, cached input and output for standard text generation."""
    if model == "gemini-3.5-flash-lite":
        return 300, 30, 2500
    if model == "gemini-3.8-flash":
        return (750, 75, 3750) if today < date(2027, 1, 1) else (1500, 150, 7500)
    raise ValueError("Missing model price")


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
                CREATE TABLE IF NOT EXISTS calls (
                    id INTEGER PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id),
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP, agent TEXT NOT NULL,
                    requested_model TEXT NOT NULL, returned_model TEXT, priced_model TEXT,
                    input_tokens INTEGER, cached_tokens INTEGER, output_tokens INTEGER,
                    cost_nanos INTEGER
                );
                CREATE INDEX IF NOT EXISTS calls_task ON calls(task_id, agent);
                CREATE TABLE IF NOT EXISTS tools (
                    id INTEGER PRIMARY KEY, call_id INTEGER NOT NULL REFERENCES calls(id),
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    name TEXT NOT NULL, arguments TEXT NOT NULL, response TEXT NOT NULL
                );
            """)

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.path, timeout=10)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys = ON")
            with db:
                yield db

    def start(self) -> str:
        task_id = str(uuid4())
        with self.connect() as db:
            db.execute(
                "INSERT INTO tasks (id, status) VALUES (?, 'running')", (task_id,)
            )
        return task_id

    def finish(
        self, task_id: str, *, result: Plan | None = None, error: str | None = None
    ):
        with self.connect() as db:
            db.execute(
                """UPDATE tasks SET status=?, result=?, error=?, finished_at=CURRENT_TIMESTAMP
                   WHERE id=?""",
                (
                    "completed" if result else "failed",
                    result.model_dump_json() if result else None,
                    error,
                    task_id,
                ),
            )

    def task(self, task_id: str) -> dict | None:
        with self.connect() as db:
            row = db.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
        if row is None:
            return None
        return {**row, "result": json.loads(row["result"]) if row["result"] else None}

    def record_call(
        self,
        task_id: str,
        agent: str,
        model: str,
        response: types.GenerateContentResponse,
    ) -> int:
        usage = response.usage_metadata
        version = response.model_version
        actual = (version or model).removeprefix("models/")
        priced = REPLACEMENTS.get(actual)
        if not priced:
            priced = next(
                (
                    v
                    for v in REPLACEMENTS.values()
                    if actual == v or actual.startswith(v + "-00")
                ),
                None,
            )
        inputs = cached = outputs = cost = None
        if usage and usage.prompt_token_count is not None:
            inputs = usage.prompt_token_count + (usage.tool_use_prompt_token_count or 0)
            cached = min(inputs, usage.cached_content_token_count or 0)
            outputs = (usage.candidates_token_count or 0) + (
                usage.thoughts_token_count or 0
            )
            if priced:
                normal, discounted, generated = rates(priced, datetime.now(UTC).date())
                cost = (
                    (inputs - cached) * normal
                    + cached * discounted
                    + outputs * generated
                )
        with self.connect() as db:
            return db.execute(
                """INSERT INTO calls (task_id, agent, requested_model, returned_model,
                   priced_model, input_tokens, cached_tokens, output_tokens, cost_nanos)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (task_id, agent, model, version, priced, inputs, cached, outputs, cost),
            ).lastrowid

    def tool(self, call_id: int, name: str, args: dict, response: dict):
        with self.connect() as db:
            db.execute(
                "INSERT INTO tools (call_id, name, arguments, response) VALUES (?, ?, ?, ?)",
                (call_id, name, json.dumps(args), json.dumps(response)),
            )

    def summary(self, task_id: str | None = None) -> dict:
        query = """
            SELECT task_id, agent, requested_model, returned_model, priced_model,
                   COUNT(*) AS calls, COUNT(*) - COUNT(cost_nanos) AS unpriced_calls,
                   SUM(input_tokens) AS input_tokens, SUM(cached_tokens) AS cached_tokens,
                   SUM(output_tokens) AS output_tokens, COALESCE(SUM(cost_nanos),0) AS nanos
            FROM calls
        """
        if task_id:
            query += " WHERE task_id=?"
        query += (
            " GROUP BY task_id, agent, requested_model, returned_model, priced_model"
        )
        with self.connect() as db:
            rows = db.execute(query, (task_id,) if task_id else ()).fetchall()

        agents, tasks, breakdown = {}, {}, []
        total = unpriced = 0
        for row in rows:
            item = dict(row)
            nanos = item.pop("nanos")
            total += nanos
            unpriced += item["unpriced_calls"]
            for group, key in ((agents, row["agent"]), (tasks, row["task_id"])):
                group[key] = group.get(key, 0) + nanos
            breakdown.append({**item, "estimated_usd": nanos / 1e9})
        return {
            "total_estimated_usd": total / 1e9,
            "unpriced_calls": unpriced,
            "by_agent_usd": {k: v / 1e9 for k, v in agents.items()},
            "by_task_usd": {k: v / 1e9 for k, v in tasks.items()},
            "breakdown": breakdown,
        }
