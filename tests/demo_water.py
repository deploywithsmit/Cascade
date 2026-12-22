"""Run from repository root with python -m tests.demo_water. Uses Gemini."""

import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from fastapi.testclient import TestClient

from cascade.main import create_app


def demonstrate(kind, prefix="trace-"):
    with TemporaryDirectory() as folder:
        app = create_app(db_path=Path(folder) / "audit.db")
        with TestClient(app) as client:
            token = client.post(
                "/auth/gov-access",
                json={"passcode": os.getenv("GOV_PASSCODE") or "CASCADE-GOV-2026"},
            ).json()["token"]
            client.headers["Authorization"] = "Bearer " + token
            x = client.get("/water/demo/" + kind).json()
            response = client.post("/water/investigate/" + str(uuid4()), json=x)
            run = client.get("/water").json()["runs"][0]
            task = run["task_id"]
            decision = client.post(
                "/tasks/" + task + "/decision",
                json={"decision": "approve", "note": "Synthetic QA review"},
            )
            record = {
                "run": run,
                "activity": app.state.ledger.activity(task),
                "review": decision.json(),
                "review_http": decision.status_code,
                "status": response.status_code,
            }
            Path(prefix + kind + ".json").write_text(json.dumps(record, indent=2))
            print(
                kind,
                response.status_code,
                run["error"],
                decision.status_code,
                flush=True,
            )


if __name__ == "__main__":
    for kind in ("combined", "dam", "leak"):
        demonstrate(kind)
