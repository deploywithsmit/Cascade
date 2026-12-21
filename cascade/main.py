import os
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import UUID

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from google import genai
from google.genai import types

from .agents import AgentError, plan
from .ledger import Ledger
from .planning import Plan, PlanRequest
from .simulation_api import router as simulation_router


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
                http_options=types.HttpOptions(timeout=60_000),
            )
        try:
            yield
        finally:
            if client is None and app.state.gemini is not None:
                app.state.gemini.close()

    app = FastAPI(title="Cascade", version="1.0.0", lifespan=lifespan)

    app.include_router(simulation_router)

    @app.get("/health")
    def health():
        return {"status": "ok", "gemini_configured": app.state.gemini is not None}

    @app.post("/plan")
    def generate_plan(request: PlanRequest) -> CompletedPlan:
        """Get three service proposals and a coordinated schedule for one area."""
        if app.state.gemini is None:
            raise HTTPException(503, "Set GEMINI_API_KEY and restart Cascade.")
        ledger: Ledger = app.state.ledger
        task_id = ledger.start()
        try:
            result = plan(app.state.gemini.models, ledger, task_id, request)
        except AgentError as exc:
            ledger.finish(task_id, error=str(exc))
            raise HTTPException(502, {"task_id": task_id, "error": str(exc)}) from exc
        except Exception:
            ledger.finish(task_id, error="Internal planning error.")
            raise
        ledger.finish(task_id, result=result)
        return CompletedPlan(task_id=task_id, **result.model_dump())

    @app.get("/tasks/{task_id}")
    def get_task(task_id: UUID):
        task = app.state.ledger.task(str(task_id))
        if task is None:
            raise HTTPException(404, "Task not found.")
        return task

    @app.get("/cost-ledger")
    def costs(task_id: UUID | None = None):
        """Summarize estimated spend in USD, optionally for a single task."""
        return app.state.ledger.summary(str(task_id) if task_id else None)

    return app


app = create_app()
