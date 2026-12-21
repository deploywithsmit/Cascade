# Cascade

Cascade coordinates traffic, water and civic complaint responses for one area.
Send a snapshot to FastAPI and get three proposals, a combined schedule, a
conflict analysis and a plain-English explanation. The API makes recommendations
only. It has no connection to live city feeds or dispatch systems.

## Run locally

Use Python 3.11 or newer. These PowerShell commands start in the project root.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

For `/plan`, set `GEMINI_API_KEY` in the new `.env` file. An existing environment variable
also works. Cascade accepts `GOOGLE_API_KEY` as a fallback. Restart after changes.

```powershell
.\.venv\Scripts\python.exe -m uvicorn cascade.main:app --host 127.0.0.1 --port 8000
```

Open [the API docs](http://127.0.0.1:8000/docs) or try the sample from a second
PowerShell window. A successful plan normally makes eight billable Gemini requests.

```powershell
$base = 'http://127.0.0.1:8000'
$plan = Invoke-RestMethod -Method Post -Uri "$base/plan" -ContentType 'application/json' -InFile .\examples\repair.json
$plan.combined_plan
$plan.explanation
Invoke-RestMethod "$base/cost-ledger?task_id=$($plan.task_id)" | ConvertTo-Json -Depth 5
```

| Endpoint | What it returns |
| --- | --- |
| `POST /plan` | The task ID, proposals, risk reasons, original and recommended impacts, combined plan and explanation |
| `GET /tasks/{task_id}` | Stored status, timestamps and final result or error |
| `GET /cost-ledger` | Estimated USD by agent and task, with token counts and model details. Filter with `?task_id=<uuid>` |
| `GET /health` | Process status and whether Gemini is configured. This does not test key validity |

Without a key, planning returns HTTP 503. Invalid input returns 422. If Gemini
fails or an agent exhausts its turn limit, HTTP 502 includes `detail.task_id`
for checking earlier charges. The API has no authentication. Keep it on
localhost or behind access controls, especially because planning spends money.

## Offline dependency simulation

These routes run locally without a Gemini key. The [NetworkX model](cascade/simulation.py)
scores a single action independently of the multi-agent schedule in `/plan`.

| Endpoint | Input | Result |
| --- | --- | --- |
| `GET /graph` | None | Node IDs and domains, directed edges with weights and descriptions |
| `POST /simulate-impact` | `action`, `area`, `time` (local 24-hour `HH:MM`) | Downstream effects, strongest paths, explanations, total severity and estimated damage in rupees |
| `POST /best-window` | `action`, `area` | Scores for 24 hourly starts and the full simulation for the earliest minimum |
| `POST /damage-estimate` | `severity`, `remaining_severity`, `spent_rs` | Baseline and remaining damage, prevented or additional damage, spend and net savings |

Use any node ID as the starting event. The alias `repair` means `pipe_repair`.
For example, compare a proposed 9 am repair against the best hour.

```python
from cascade.simulation import estimate_damage, find_best_window, simulate_impact

baseline = simulate_impact("pipe_repair", "MG Road", "09:00")
best = find_best_window("pipe_repair", "MG Road").best_window
avoided = estimate_damage(baseline.total_severity) - best.estimated_damage_rs
print(best.time, avoided)  # 00:00 83422
```

For the same comparison over HTTP, post the two total scores and an example
spend to `/damage-estimate`.

```json
{"severity": 726.4, "remaining_severity": 392.71, "spent_rs": 20}
```

The app can display “Spent Rs.20 to prevent an estimated Rs.83,422 in damage.”
The caller supplies whole rupees separately from the USD ledger. Net savings
subtract spend and can be negative. The illustrative rate is Rs.250 per
severity point, rounded to the nearest whole rupee for each scenario.

Each path starts at 100 points. Each edge multiplies the score by its weight.
Road use, water demand and nighttime noise sensitivity adjust the score on
entry to the corresponding effect. MG Road and Residential have example
profiles. Other names use a shared default. The total sums each downstream
node's strongest score once, excluding the starting event, so it can exceed
100. Feedback loops cannot inflate the total.

The weights, profiles and rate are illustrative and lack city calibration.
Use the window search for flexible work only. It models start-hour conditions
and omits duration, calendar constraints and the cost of waiting.

## Planning behavior

The [sample request](examples/repair.json) supplies the area, objective, current
and off-peak congestion percentages, leak severity (`none`, `minor`, `major`),
affected households and complaint clusters. Use an empty list for no clusters.
Set optional `cascade_risk` to true to request deeper coordination explicitly.

| Agent | Gemini function | Role |
| --- | --- | --- |
| traffic | `get_traffic_status` | Monitor or propose a diversion |
| water | `get_water_status` | Monitor, inspect or repair according to leak severity |
| civic-complaints | `get_complaint_clusters` | Monitor, notify residents or send a field crew |
| coordinator | `simulate_impact` | Compare timings for the proposed actions and explain the lowest-harm schedule |

Each agent receives only its own function declaration. The [agent loop](cascade/agents.py)
requires a successful tool call, checks the requested area, runs Python locally
and sends the original model turn and matching function responses back through
the [Google Gen AI SDK](https://googleapis.github.io/python-genai/). It handles
multiple calls per response and validates the final JSON. Each agent has at most
five model turns with up to four function calls per turn.

The [simulator](cascade/planning.py) compares all combinations of `now` and
`next_off_peak` for the three proposed actions. Major leaks require repair now.
The score adds closure congestion (halved with a matching diversion), blocked
crew access, mistimed diversion and service delay penalties. Ties favor fewer
conflicts, then fewer changes. The coordinator must return the winning schedule.
The API lists unresolved conflicts and each penalty. These illustrative weights
have no city calibration. The minimum applies only to the supplied actions,
two time windows and these scoring rules.

## Models, costs and storage

The three domain agents request `gemini-2.5-flash`. The coordinator requests
`gemini-2.5-pro` only for an explicit flag, a domain agent's risk flag, a
major leak or a conflict in the proposed schedule. Otherwise it uses Flash.

[Google's deprecation notice](https://ai.google.dev/gemini-api/docs/deprecations)
lists redirects from those IDs to `gemini-3.5-flash-lite` and `gemini-3.8-flash`
respectively. The [ledger](cascade/ledger.py) records requested, returned and
priced models separately. It uses the returned version where recognized and
the documented redirect when the version is absent or repeats the requested ID.

Costs use the [standard paid text rates](https://ai.google.dev/gemini-api/docs/pricing),
including cached input and thinking tokens. Rates for 3.8 Flash change on
January 1, 2027 UTC. Costs are stored as integer billionths of a dollar at call
time. Missing usage and unknown versions increase `unpriced_calls` and contribute
no amount to the estimate. Free allowances, discounts and requests without a
returned Gemini response can cause differences from the provider invoice.

SQLite defaults to `cascade.sqlite3`. Set `CASCADE_DB` to another file path
to change it. The database holds tasks, model usage and tool arguments and
results. Snapshots are sent to Gemini and may appear in local logs. Avoid
personal information in the objective and cluster labels.

## Verify offline

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check cascade tests
```

Tests use disposable SQLite files and simulate Gemini at the HTTP boundary,
exercising the actual SDK serialization and FastAPI routes without a key.
