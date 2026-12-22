# Cascade

Cascade coordinates traffic, water and civic complaint responses for one area.
Send a snapshot to FastAPI and get three proposals, a combined schedule, a
conflict analysis and a plain-English explanation. The API makes recommendations
only. It has no connection to live city feeds or dispatch systems.

## Run the full stack with Docker

Start Docker Desktop in Linux container mode or use Docker Engine with Compose.
Run this from the repository root.

```powershell
docker compose up --build -d --wait
docker compose ps
```

| Service | Local URL |
| --- | --- |
| Citizen portal | [Home](http://127.0.0.1:5173/) |
| Government demo | [Access page](http://127.0.0.1:5173/gov/access) |
| Planning and simulation | [API docs](http://127.0.0.1:5173/api/docs) |
| Civic complaints | [API docs](http://127.0.0.1:5173/civic/docs) |

Nginx serves the production React build and forwards `/api/` and `/civic/` to
the two internal FastAPI containers. Only Nginx publishes a port, bound to
localhost. Set `CASCADE_PORT` in the root `.env` to change the default 5173.
The [frontend](frontend/README.md) uses the real services by default. The
Settings screen can switch to isolated demo data. The gateway URL should
point to the origin that serves both prefixes.

## Hackathon walkthrough

Open [the command center](http://127.0.0.1:5173/gov/access) in FastAPI mode. The demo passcode is CASCADE-GOV-2026 unless replaced in the environment. Use Map for the offline Leaflet district. The City view follows Pune road geometry. Dams and Panshet Valley show Khadakwasla, Panshet and Varasgaon. Localities and dam positions are geographic references. Service boundaries, pipes, facility locations, measurements and incidents are simulated. Toggle layers, select a pipe and trigger Cascade failure. The scenario is shared across signed-in sessions. Gemini planning is checked by default in the dashboard and uses paid calls. Uncheck it before triggering an incident for offline rules. A failed Gemini run requires a reset and retry. The server never silently substitutes an offline plan.

For each of the ten incidents, the water, traffic and civic agents select supported simulation actions and propose how to apply them. The coordinator orders the preparations and explains tradeoffs within the lowest-cost eligible window. The simulator enforces isolation for leaks after preparations, then restoration and verification. Review the ordered plan and forecast before selecting **Approve simulation**.

Each five-second monitor cycle applies one action and saves the resulting readings in SQLite. The Response layer marks the action on the affected street network. Expand completed steps for earlier readings. Remaining risk scales the original 12-hour estimate by the relative burden of pressure deviation, loss, unmet or excess demand, congestion above 30% and open reports. The window comparison stays fixed for reference. All coefficients are illustrative. Reset clears the active simulation. No physical operations occur. Monitoring shows operator-supplied data separately.

Reports creates a synthetic 15-day baseline ending yesterday UTC at first startup. The service generates subsequent periods every 15 days and catches up after downtime. Manual reports do not shift the schedule. Choose a historical period or generate one now and export a two-page PDF. Population-based demand and a rule-based allocation model use modeled capacity and reserve. These figures are separate from observed sensor alerts. Economic projections combine graph disruption estimates with assumed loss, traffic, supply and complaint costs. They are illustrative only.

Run the dashboard checks from the root with `.venv\Scripts\python -m pytest tests/test_twin.py` and `.venv\Scripts\python -m tests.browser_twin` with Chrome, Playwright and the Compose frontend running. The latter uses an isolated planner and synthetic data.

## Run water scenarios

Sign into the [control room](http://127.0.0.1:5173/gov/access) and open **Dam & pipeline planning**.
Choose **Dam shortage**, **Pipeline leak** or **Combined emergency** for a synthetic
preview. Edit the storage and sensor fields or the JSON, then select **Recalculate**.
**Investigate with Gemini · paid** sends the scenario through seven stages with paid provider
calls. Keep the tab open or revisit the page to see progress. Inspect evidence and
handoffs before reviewing a recommendation. Failed or escalated runs cannot be approved.
There are no live water feeds, official policy records, dispatch or control connections.

See [verification and reproducible tests](VERIFICATION.md) for units, assumptions,
evidence, limitations, and database rollback. The authenticated API exposes
`GET /water/demo/{kind}`, `POST /water/preview`, `POST /water/investigate/{event}`
(UUID idempotency key), `GET /water` and `GET /activity`. Apply the gateway prefix
`/api` in Docker. Decisions use the existing task review endpoint.

## Run a coordinated response

1. Submit a report at [Report](http://127.0.0.1:5173/report). The optional
   six-digit code comes from the civic service, which simulates SMS delivery.
   The service accepts JPEG, PNG or WebP files up to 5 MB and 20 megapixels.
   Track the returned `CMP-` or `CLU-` reference at [/track](http://127.0.0.1:5173/track).
2. Open the [control room](http://127.0.0.1:5173/gov/access). The default
   demo passcode is `CASCADE-GOV-2026`. Set `GOV_PASSCODE` to change it.
   Sessions expire after eight hours or on planner restart.
3. Choose **Complaints & Clusters → Clusters → Details → Plan response**.
   Enter the current and off-peak congestion percentages, leak severity and
   affected household count. The app has no sensor feed. **Generate Gemini plan**
   makes paid calls. Opening a page or syncing agent activity only reads data.
4. The planner requests unresolved complaint counts for the selected area from
   the civic API. It stores that snapshot, the result and the officer's decision.
   Approval makes the recommendation visible on the cluster's tracking page.
   Decisions are final for that task. A new plan gets a new task ID.
   No municipal work is dispatched.

The stack starts without a key. To enable `POST /api/plan`, set
`GEMINI_API_KEY` in the root `.env` or your shell and rerun
`docker compose up -d --wait`. Compose passes the key only to the planner.
Keep this local prototype on localhost. The officer session protects reviews,
status changes and dashboard lists. Public endpoints include tracking,
simulation, reference-based lookups. Use synthetic data.

Try the offline simulator without Gemini.

```powershell
$base = 'http://127.0.0.1:5173'
Invoke-RestMethod "$base/api/health"
Invoke-RestMethod "$base/civic/health"
Invoke-RestMethod -Method Post -Uri "$base/api/best-window" -ContentType 'application/json' -Body '{"action":"repair","area":"MG Road"}'
```

The two SQLite databases use separate named volumes, `planner-data` and
`civic-data`. They start empty and are independent of any host database.
To add sample complaints once, run `docker compose exec civic python -m scripts.seed`.
Use `docker compose logs -f` to follow logs and `docker compose down` to stop
the stack while keeping the data. Adding `--volumes` deletes both databases.

## Run the planning API locally without Docker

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
$login = Invoke-RestMethod -Method Post -Uri "$base/auth/gov-access" -ContentType 'application/json' -Body (@{passcode=(Read-Host -MaskInput 'Officer passcode')} | ConvertTo-Json)
$plan = Invoke-RestMethod -Method Post -Headers @{Authorization="Bearer $($login.token)"} -Uri "$base/plan" -ContentType 'application/json' -InFile .\examples\repair.json
$plan.combined_plan
$plan.explanation
```

| Endpoint | What it returns |
| --- | --- |
| `POST /plan` | The task ID, proposals, risk reasons, original and recommended impacts, combined plan and explanation |
| `GET /tasks/{task_id}` | Stored status, timestamps and final result or error |
| `GET /health` | Process status and whether Gemini is configured. This does not test key validity |

Without a key, planning returns HTTP 503. Invalid input returns 422. If Gemini
fails or an agent exhausts its turn limit, HTTP 502 includes `detail.task_id`
for checking tool evidence. Planning requires authentication. See [backend controls and data requirements](DATA_CONNECTIONS.md).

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
The caller supplies whole rupees for operational expenses. Net savings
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

## Models and storage

The routine agents use `gemini-3.5-flash-lite`. The coordinator requests
`gemini-3.8-flash` for explicit or agent flags, major leaks or schedule conflicts.
On a timeout or HTTP 502, 503 or 504 the coordinator switches to Flash Lite and
logs the fallback. Flash Lite has at most two transient retries per agent within
the five-turn limit. Failed tasks retain tool evidence.

SQLite defaults to `cascade.sqlite3`. Set `CASCADE_DB` to another file path
to change it. The database holds tasks, agent activity and tool arguments and
results. Snapshots are sent to Gemini and may appear in local logs. Avoid
personal information in the objective and cluster labels.

## Run all services without Docker

Install `requirements-dev.txt` in the root environment. Start the planning API
as above on port 8000. In another PowerShell terminal, from the project root,
run `.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir civic-complaints-backend --port 8001`.
In a third terminal run `npm ci` and `npm run dev` inside `frontend`. Vite proxies
`/api` and `/civic` to these two ports. For custom server addresses set
`CIVIC_URL` on the planner and `PLANNER_URL` on the civic process.

## Verify offline

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest tests -q
Push-Location civic-complaints-backend
..\.venv\Scripts\python.exe -m pytest tests -q
Pop-Location
.\.venv\Scripts\ruff.exe check cascade tests
```

Tests use disposable SQLite files and simulate Gemini at the HTTP boundary,
exercising the actual SDK serialization and FastAPI routes without a key.

## Google Maps

Set GOOGLE_MAPS_BROWSER_KEY in the root .env and run `docker compose up -d --wait api` from the repository root. Sign in again and reload Command center. A browser key is visible to users. Restrict it to Maps JavaScript API and authorized HTTP referrers such as http://127.0.0.1:5173/* and http://localhost:5173/*. Never use the Gemini key. Maps requests may incur provider charges.

Google Maps and the offline renderer share the same Pune road geometry. The blue dam and reservoir, storage figures, feeder line, pipes, tanks, pumps, traffic incidents and complaints are illustrative. Google traffic is a separate optional provider layer. Monitoring shows only submitted geometries. When using Google Maps, viewport locations are sent to Google. Leave the key unset for local-only map rendering.

### Pune map provenance

The bundled frontend/src/pages/gov/puneRoads.json stores twelve GeoJSON-order driving paths matched by [OSRM](https://project-osrm.org/) to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) road data (ODbL). Routing can include flyovers and one-way detours. These are demonstration alignments only, unsuitable for engineering or excavation. Reference points for [Khadakwasla](https://mbimph.com/index.php/UPJOZ/article/download/3473/3116/5202), [Panshet](https://mapcarta.com/W207470489) and [Varasgaon](https://en.wikipedia.org/wiki/Varasgaon_Dam) are approximate dam markers, not surveyed extents. No real reservoir volume or pipeline connectivity is inferred.

### Department response and timestamps

Choose a response mode before approval. Automatic demo simulates the two departments. Manual demo provides private links under the map for Traffic and Water. Open both tasks, accept each assignment and start work. Once each team's map steps finish, submit its completion report. Verification waits for both reports. Reset invalidates all task links. Times in the incident timeline are in IST.

For external notices set SMTP_USER, SMTP_PASSWORD (an app password where applicable), SMTP_HOST (implicit TLS on port 465), TRAFFIC_EMAIL and WATER_EMAIL in the local .env and run `docker compose up -d --wait api`. Leave CASCADE_PUBLIC_URL empty for the hackathon. Open emailed links on the laptop running Cascade. They use http://127.0.0.1:5173 by default and respect CASCADE_PORT. For other devices, optionally set CASCADE_PUBLIC_URL to a reachable HTTPS frontend origin. Select Send real emails explicitly to contact the configured addresses. The server records SMTP acceptance separately from recipient acknowledgement. The email links open a task page where the recipient submits their report directly to Cascade. Whoever holds a link can act for that department until reset or closure. Use test addresses and keep links private. Infrastructure and recovery checks remain simulated.

### Incident clocks and locality updates

Select a clock before starting a new exercise. Accelerated mode starts at the selected Pune time, defaults to 13:00, and assigns a review interval of 8–22 minutes. A four-hour base produces a simulated repair of three to five hours. The schedule is saved once per incident. Each monitor cycle advances one approved step. Actual activity timestamps remain in the audit log. The selected repair target excludes waiting an additional six hours for off-peak work.

Elapsed mode starts at the server time and enforces a 15-minute review period. The officer still approves manually. The chosen repair duration starts at approval. Each step waits for its scheduled time and any required department input. A restart or delayed acknowledgement can extend the finish time.

After verification, the dashboard and history show a simulated WhatsApp update. The public portal displays the five latest simulated updates for the selected locality. No WhatsApp messages leave Cascade. Local demo emails use the configured department addresses for previews only. External delivery requires explicit SMTP mode and setup.

### Dam shortage walkthrough

1. Sign in and open **Dam & pipeline planning**. Alternatively select **Dams** on the command centre map and use **Explore dam shortage simulation**. Map markers show reference locations only. The simulation uses a generic demo reservoir.
2. Choose **Dam shortage**. The preview runs automatically using synthetic inputs. MCM means a million cubic metres. Capacity is the maximum modelled storage. Storage includes the inaccessible dead volume and the protected reserve. Live water excludes dead storage. Usable water also excludes reserve.
3. Try the sample with 32 MCM stored, capacity 100, dead storage 5 and reserve 10. This leaves 27 live and 17 usable. Under **Delayed monsoon**, month one ends with 6.30 usable. Month two has 4.00 unmet demand. Month three misses the household minimum by 1.40. Escalation means the simulation requires officer attention and approval is blocked.
4. Change storage or open **Monthly inflow, commitments and evaporation**. Enter water arriving each month, contracted amounts, monthly evaporation depth and reservoir surface area. Do not count runoff twice. Select **Recalculate** after edits. Each month is a model period, not a calendar forecast.
5. Compare **Baseline** (entered conditions), **Delayed monsoon** (40% inflow), **Drought** (10%), **Higher demand** (25% increase) and **Persistent leak** (720 leak hours per month). The chart shows usable water remaining at month end on a shared scale. Zero can mean water is still held in reserve.
6. Expand **Monthly balance and sector allocations** and choose a month. Incoming water increases storage. Evaporation and leaks reduce it. Commitments precede allocations. A commitment gap means promised volume could not be supplied. Reserve shortfall measures how far protected storage fell below target. Losses exceeding live water are impossible to supply. Overflow is modelled surplus above capacity. Sector shortage is demand minus allocated volume. Review marks a gap or possible reserve pressure.
7. **Model assumptions and conservation review** explains illustrative conservation targets. Changing the comparison does not change the delayed monsoon basis used for officer review. **Recalculate** is a free preview. **Investigate with Gemini · paid** creates a saved investigation. Expand **Inspect investigation and evidence** below to review it. Approval or rejection applies only to the simulation.
8. If a value is rejected, check units, non-negative amounts, storage between dead volume and capacity, and dead volume plus reserve within capacity. Reload the sample if advanced JSON is invalid or the input is older than one hour. Reloading discards edits. Historical runs keep their original results.

No live feed, verified forecasts, flood warnings or dam controls are provided. For actual decisions use verified information and instructions from the relevant authorities.

### Pipeline leak walkthrough

1. Open **Dam & pipeline planning** and choose **Pipeline leak**. The synthetic sample runs automatically. **Segment to edit** switches between sensors without discarding edits. Recalculate checks all segments.
2. Start with S2 on B → C. Current pressure is 2 bar against a usual 5 bar. Inlet is 110 L/s and outlet is 40 L/s. Enter values from the same interval. Blank flow or pressure means unknown. Zero is a measured value.
3. Under **Known water use and operating conditions**, enter branch and tank use, usual pressure, previous pressure, meter tolerance and operating state. **Detection thresholds** controls the required pressure drop, observation time and high loss threshold. Select **Recalculate**.
4. With the original readings the pressure drop is 3 bar and unexplained flow is 70 L/s. At that rate for 60 minutes the estimate is 252 cubic metres. The 2 L/s tolerance produces 244.8–259.2 cubic metres. This is a sensitivity range, not a probability interval. The suspected segment serves a hospital in this simulation.
5. Try 5 minutes to see a short-window warning. Then set 60 minutes, current pressure 5 and branch use 70. Recalculate. All flow is accounted for and pressure matches baseline. This demonstrates a different explanation, not a verified repair.
6. Check readings means the evidence is incomplete or inconsistent. Check for reversed meters, missing data, changed pump or valve state and stale observations. Reload the sample after one hour. A suspected leak requires field verification. Model valve references do not authorize isolation.
7. Preview is free. **Investigate with Gemini · paid** stores a review. Inspect the evidence under **Agent activity and officer review**. The officer assessment also considers supply, access and delayed monsoon risks. No physical repair or dispatch occurs.

## 15-day dam operations

Open **Dam & pipeline planning → 15-day dam operations**. This advisory workflow is separate from the seasonal calculator, the distribution report and the incident simulator. The application does not open gates, dispatch equipment or confirm physical execution.

### Local walkthrough

1. Choose **Run training cycle** and wait for the worker to calculate the plan. This is an isolated synthetic example with simulated mail, no weather calls and no Gemini charges.
2. Read the proposed reduction, rationale and daily balances. Switch the graph between Storage, Distribution, Temperature and Evaporation. Choose a day below the graph to see its temperature, evaporation, humidity, wind, rainfall and risk. Expand **Water balance** for all volumes including shortage and overflow. Open **Weather, calculations and alternatives** to inspect the assumptions.
3. Enter a decision note. **Request changes** recalculates a new revision using your minimum conservation percentage. Gemini also receives the note in external mode. Review the new version before approving. **Reject plan** closes the proposal. **Approve plan** starts daily monitoring.
4. In training, use **Simulate unexpected storage drop** to see a hold. A real exception requires a fresh department report and a new officer decision.
5. Expand **Audit log** to inspect the submitted data, calculations, messages, officer identity and execution updates. The dashboard shows up to 12 recent cycles per reservoir and mode. Older entries remain in SQLite.

### Pune reservoir coverage

The [Khadakwasla project summary](https://www.mpcb.gov.in/sites/default/files/public_hearing/exe_summary/2025-01/Executive_Summary_English_08012025.pdf#page=3) lists Khadakwasla, Panshet, Varasgaon and Temghar. The comparison table uses its published capacities for reference only. [Temghar map position](https://www.mahahp.gov.in/images/Publication%2001072019%20onwards/DSR_2021-22/ADHSR_2021-22_PUNE_REGION.pdf#page=55) is approximate. Use the department report for actual measurements and coordinates. Select a dam to inspect its cycles. Train all dams creates four independent synthetic plans with identical inputs and no live emails. Training data never populates the department comparison.

### Connecting department reservoirs

Leave DAM_AUTOMATION unset or 0 until approved for real outreach. Configure these in the local .env, never in frontend code.

- Leave DAM_NAME and DAM_NAMES blank to schedule the four Pune dams independently. DAM_NAMES overrides the default schedule with a comma-separated list. The legacy DAM_NAME setting still restricts scheduling to one site. Each name must match its department report exactly. Use 2–70 letters, digits, spaces, periods, underscores or hyphens.
- WATER_EMAIL receives report and work requests. OFFICER_EMAIL receives approvals and exceptions. SMTP_USER and SMTP_PASSWORD enable implicit TLS email on port 465. SMTP_HOST defaults to smtp.gmail.com. Without CASCADE_PUBLIC_URL the private links only work on the Cascade laptop. For remote use provide an authenticated, reachable HTTPS deployment with individual officer accounts. Keep task links private. Anyone holding the link can submit readings for that active cycle.
- GOOGLE_WEATHER_API_KEY is a dedicated server key with Google Weather API enabled. GEMINI_API_KEY is required for function calling. Check provider billing, data-sharing permissions and permitted retention before enabling real data. The weather service receives coordinates. Gemini receives the dam identifier, calculations and officer feedback.
- DAM_FEED_URL and DAM_FEED_TOKEN are optional for an HTTPS department integration. With no feed the department supplies the structured data via its private link. No email inbox scraping or PDF extraction is provided.
- Set DAM_AUTOMATION=1 and run docker compose up -d --wait api. Once configured, startup triggers one request per scheduled dam immediately. This can send email and incur provider charges. Subsequent requests are due every 15 days. Keep the service and its SQLite volume available. One API worker is recommended. Set the switch to 0 and recreate the API to pause external communications.

A report is due after 24 hours. An overdue report generates a departmental reminder every 24 hours and an officer escalation on the first missed deadline. A newer collection supersedes old unsubmitted requests. The scheduler checks every ten seconds between jobs. A missed cycle while offline is picked up on restart. SMTP acceptance does not prove receipt. Failed or interrupted submissions require operator follow-up. The worker does not automatically resend an ambiguous SMTP submission.

### Department data contract

The private task page accepts JSON uploads or pasted structured data. Use the blank template. Use ISO timestamps with timezone offsets and daily dates in YYYY-MM-DD. Use MCM (million cubic metres) for all volumes and MCM per day for daily flows. Report a common daily measurement interval for all flows.

- dam, source, latitude, longitude, observed_at, level_m, storage, capacity, area_km2. The timestamp must be less than 24 hours old. Level is reported in metres against the operator's datum. Future storage is predicted as volume. A calibrated level-volume curve would be needed to predict future elevation.
- inflow excludes rainfall directly on the reservoir. outflow is the total release including fixed_release, delivered consumption, leakage and other_losses. demand is requested supply before conservation.
- dead and reserve are separate protected volumes. essential is the daily minimum supply. max_outflow is the total daily ceiling. evaporation_factor is an operator-supplied model coefficient in mm/day per kPa at zero wind.
- history contains 7–730 distinct earlier days with day, inflow, demand, consumption, temperature_c, humidity_pct, wind_kmh and rain_mm. Use representative seasonal records.
- An approved cycle accepts progress notes and readings with observed_at, level_m, storage, inflow, outflow, demand, consumption, leakage and other_losses. Missing updates for 24 hours or a material deviation pause the plan. The current 10% comparison tolerance for expected storage, deliveries, inflow, demand, outflow and losses is a prototype rule requiring local validation. Reserve, outflow and essential limits are checked separately.
- The optional read-only feed is polled every 15 minutes using GET with cycle, dam and kind=report or kind=reading. A configured token is sent as Bearer authorization. Return the raw report object, or an object with reading and note for execution updates. Return HTTP 204 when nothing new is available. A fresh report after an exception triggers replanning.

### Calculations and limitations

The 15 days start on the report date in IST. The Google Weather daily endpoint provides at most ten dates. Only complete metric days are used. Temperature averages minimum and maximum, humidity and wind average the two periods and precipitation sums both quantities. Missing dates use the historical monthly mean or the available history if no same-month records exist. These are high-uncertainty estimates. A total Google Weather failure blocks external approval.

The simplified evaporation estimate multiplies the supplied coefficient by the saturation vapour pressure deficit in kPa and a wind multiplier of 1 + wind_kmh / 3.6. Millimetres times area in square kilometres times 0.001 yields MCM. Rainfall is direct surface rain only. Inflow blends current and historical seasonal inflow equally. Demand and consumption blend the current day and historical weekday means. No catchment routing, validated hydraulic model or probabilistic flood warning is implied.

The planner compares 0%, 5%, 10%, 15% and 20% conservation targets above the domestic minimum. It minimises critical days first, unmet target second and reduction third. It assumes the target is achieved and reported losses persist. Gemini must select the validated optimum and explain the action priorities. Critical projections, unmet targets, stale reports and invalid agent outputs block approval. Compare estimates against verified department instructions before any field decision. Audit records are ordinary SQLite records, not a tamper-proof compliance archive.
