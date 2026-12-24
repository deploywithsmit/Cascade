import asyncio
import hashlib
import logging
import os
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path
from time import monotonic
from typing import Annotated, Literal
from uuid import UUID

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from google import genai
from google.genai import types
from pydantic import Field

from . import dam_cycle, plan_mail, twin
from .agents import AgentError, plan
from .bridge import ClusterPlan, snapshot
from .controls import (
    accounts,
    authenticate,
    expire,
    mount_controls,
    paused,
    provider_result,
    throttle,
)
from .ledger import Ledger
from .operations import mount
from .planning import Plan, PlanRequest, Record
from .simulation_api import router as simulation_router


class Login(Record):
    passcode: str = Field(max_length=256)


class Review(Record):
    decision: Literal["approve", "reject"]
    note: str = Field(default="", max_length=2000)


class CompletedPlan(Plan):
    task_id: str


def create_app(
    *, db_path: Path | None = None, client: genai.Client | None = None
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        load_dotenv(".env")
        app.state.ledger = Ledger(
            db_path or Path(os.getenv("CASCADE_DB", "cascade.sqlite3"))
        )
        key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        app.state.gemini = client
        if client is None and key:
            app.state.gemini = genai.Client(
                api_key=key,
                vertexai=False,
                http_options=types.HttpOptions(
                    timeout=60_000, retry_options={"attempts": 1}
                ),
            )
        app.state.users = accounts()

        async def sweep():
            while True:
                await asyncio.sleep(5)
                try:
                    await asyncio.to_thread(twin.tick, app.state.ledger)
                    await asyncio.to_thread(expire, app.state.ledger)
                except (sqlite3.Error, ValueError):
                    logging.getLogger(__name__).warning(
                        "Monitor cycle failed, retrying on next interval"
                    )

        expire(app.state.ledger)
        twin.tick(app.state.ledger)
        with app.state.ledger.connect() as db:
            db.executescript(dam_cycle.SCHEMA)
            db.execute("CREATE TABLE IF NOT EXISTS savings_feed (url TEXT PRIMARY KEY, payload TEXT, checked TEXT)")
        from . import savings
        rates_timer = asyncio.create_task(savings.worker(app.state.ledger)) if db_path is None else None
        reservoir_timer = asyncio.create_task(
            dam_cycle.worker(app, external=db_path is None)
        )
        async def mail_worker():
            while True:
                if db_path is None:
                    try:
                        await asyncio.to_thread(plan_mail.deliver, app.state.ledger)
                    except sqlite3.Error:
                        logging.getLogger(__name__).warning("Department mail queue unavailable")
                await asyncio.sleep(2)

        notices = asyncio.create_task(mail_worker())
        timer = asyncio.create_task(sweep())
        try:
            yield
        finally:
            if rates_timer:
                rates_timer.cancel()
                await asyncio.gather(rates_timer, return_exceptions=True)
            reservoir_timer.cancel()
            notices.cancel()
            await asyncio.gather(notices, return_exceptions=True)
            await asyncio.gather(reservoir_timer, return_exceptions=True)
            timer.cancel()
            await asyncio.gather(timer, return_exceptions=True)
            if client is None and app.state.gemini is not None:
                app.state.gemini.close()

    app = FastAPI(title="Cascade", version="1.0.0", lifespan=lifespan)

    app.include_router(simulation_router)

    sessions = {}

    @app.post("/auth/gov-access")
    def login(request: Login):
        return authenticate(
            app.state.ledger, app.state.users, sessions, request.passcode, monotonic()
        )

    def official(authorization: str = Header(default="")):
        session = sessions.get(authorization[7:])
        if (
            not authorization.startswith("Bearer ")
            or not session
            or session[0] <= monotonic()
        ):
            raise HTTPException(401, "Sign in again to review plans.")
        return {"user": session[1], "role": session[2]}

    write, review = mount_controls(app, official)
    twin.mount(app, official, write, review)
    dam_cycle.mount(app, official, review)
    mount(app, official, write)

    # Public browser credential only. Restrict this key to the app's HTTP referrers.
    @app.get("/maps/config")
    def maps_config():
        return {"browserKey": os.getenv("GOOGLE_MAPS_BROWSER_KEY", "").strip()}

    @app.get("/auth/session")
    def session_status(user: Annotated[dict, Depends(official)]):
        return {"authenticated": True, **user}

    @app.get("/clusters/{cluster_id}/plan")
    def public_plan(cluster_id: int):
        return app.state.ledger.public_plan(cluster_id)

    @app.get("/tasks", dependencies=[Depends(official)])
    def list_tasks(limit: int = Query(100, ge=1, le=200), offset: int = Query(0, ge=0)):
        return app.state.ledger.tasks(limit=limit, offset=offset)

    @app.post("/tasks/{task_id}/decision", dependencies=[Depends(official)])
    def decide(task_id: UUID, request: Review, user: Annotated[dict, Depends(review)]):
        ledger = app.state.ledger
        expire(ledger)
        if not ledger.decide(
            str(task_id),
            request.decision,
            request.note,
            user["user"],
        ):
            raise HTTPException(
                409, "This plan is unavailable or has already been reviewed."
            )
        return ledger.task(str(task_id))

    @app.get("/health")
    def health():
        return {"status": "ok", "gemini_configured": app.state.gemini is not None}

    @app.post("/plan")
    def generate_plan(
        request: PlanRequest | ClusterPlan,
        user: Annotated[dict, Depends(write)],
        idempotency_key: Annotated[UUID | None, Header()] = None,
    ) -> CompletedPlan:
        """Get three service proposals and a coordinated schedule for one area."""
        if app.state.gemini is None:
            raise HTTPException(503, "Set GEMINI_API_KEY and restart Cascade.")
        ledger: Ledger = app.state.ledger
        throttle(ledger, "plan:" + user["user"], 12)
        fingerprint = hashlib.sha256(request.model_dump_json().encode()).hexdigest()
        cluster_id = None
        if isinstance(request, ClusterPlan):
            cluster_id = request.cluster_id
            request = snapshot(request)
        key = user["user"] + "/" + str(idempotency_key) if idempotency_key else None
        task_id, prior = ledger.claim(request, cluster_id, key, fingerprint)
        if prior:
            old = ledger.task(task_id)
            if prior != fingerprint or old["status"] != "completed":
                raise HTTPException(409, "Key already used or task incomplete")
            return CompletedPlan(task_id=task_id, **old["result"])
        if paused(ledger):
            ledger.finish(task_id, error="Provider paused")
            raise HTTPException(503, "Provider paused after repeated failures")
        try:
            result = plan(app.state.gemini.models, ledger, task_id, request)
        except AgentError as exc:
            if ledger.task(task_id)["status"] == "cancelled":
                raise HTTPException(409, "Cancelled") from exc
            provider_result(ledger, False)
            ledger.finish(task_id, error=str(exc))
            raise HTTPException(502, {"task_id": task_id, "error": str(exc)}) from exc
        except Exception:
            ledger.finish(task_id, error="Internal planning error.")
            raise
        provider_result(ledger, True)
        ledger.finish(task_id, result=result)
        if ledger.task(task_id)["status"] != "completed":
            raise HTTPException(409, "Cancelled")
        return CompletedPlan(task_id=task_id, **result.model_dump())

    @app.get("/tasks/{task_id}", dependencies=[Depends(official)])
    def get_task(task_id: UUID):
        task = app.state.ledger.task(str(task_id))
        if not task:
            raise HTTPException(404, "Task not found.")
        return task

    @app.get("/activity", dependencies=[Depends(official)])
    def activity(task_id: UUID | None = None):

        return app.state.ledger.activity(str(task_id) if task_id else None)

    return app


app = create_app()
