# Backend follow-up

This section supersedes the earlier partial-feature rows below. No UI edits. See [data handoff](DATA_CONNECTIONS.md) and [sample reading](examples/readings.json).

| Area | Status | Verification |
|---|---|---|
| Radial network hydraulic screening and multi-valve isolation | SIMULATED | NetworkX reachability, head loss, backup supply and pressure bounds tested. Looped, transient and calibrated utility models remain BLOCKED pending engineering data. |
| Named administrator, officer, operator and auditor permissions | PASS | Optional named accounts replace the demo fallback. Review expiry, withdrawal and cancellation during a provider request tested. No government directory connected. |
| Access, replay and resilience | PASS | Planner requires login, SQLite quotas and provider breaker, duplicate-key replay and conflicting-key rejection, untrusted objective regression. No claim of general prompt-injection immunity or multi-host readiness. |
| Sensor history, provenance and GIS API | PASS | Validated batches, stale detection, source separation, time ordering, GeoJSON and duplicate handling tested. External collection and measured calibration remain BLOCKED. No map renderer added. |

Planner suite 60 passed. Civic suite 6 passed. Chrome review script passed. First browser preview check encountered temporary nginx 502 during container replacement. After recovery the test counted hidden historical meters too. Scoped the test to visible meters and waited for each response. All three previews and malformed input passed. Ruff and diff checks passed. No new paid Gemini run in this follow-up.

New files cascade/network.py, controls.py, telemetry.py, tests/test_controls.py, DATA_CONNECTIONS.md and examples/readings.json. Modified planner modules, civic status authorization, Compose environment, tests and documentation. SQLite automatically creates interventions, quotas, observations, request_keys and provider_errors without dropping old data. For rollback restore the prior application and matching database snapshot from backup.

---

# Cascade upgrade audit and plan

Baseline before edits — Compose API, civic and nginx healthy. Planner/simulator 25 passed, civic 6 passed, frontend lint and production build passed with react-compiler-runtime directive warning.

React/Vite LiveProvider reads FastAPI tasks, civic reports, clusters and NetworkX graph via nginx. CascadeContext supplies separate synthetic fixtures. Civic SQLAlchemy stores complaints, photos and OTP state. The bridge reads unresolved clusters. SQLite Ledger ties tasks to snapshots, calls, tools, projections, fallbacks and decisions. Traffic, water and civic-complaints propose actions from one tool each. Coordinator runs schedule simulation. Missing seasonal, sensor and logistics calculations. SMS simulated. No control integration.

Plan — decouple prices from shared audit rows in ledger.py, replace dashboard billing dependencies with tool events, extend agents.py to select multiple tools, store typed scenarios and handoffs alongside tasks, reuse decisions, add officer panel and oracle tests. Preserve historical nullable columns on existing installations for rollback. No new runtime dependencies. Verify SDK loop, access checks, three synthetic scenarios and build.

## Delivery status

This is a local decision-support prototype. Inputs in Water planning are synthetic, including field confirmations, civic counts, policy and travel estimates. Live Gemini is a real external integration. The physical city is simulated. There is no government dispatch interface. Earlier JSON traces are test artifacts, never operational records.

| Capability | Status | Evidence or boundary |
|---|---|---|
| Existing planning, tool responses, fallback, snapshots and officer decisions | PASS | tests/test_api.py verifies SDK transport, tool IDs and replies, invalid arguments, risk routing, coordinator constraint enforcement, cluster bridge, decisions and error redaction. |
| Existing complaint and simulation APIs | PASS | Civic suite and tests/test_simulation.py. Citizen pages were not individually retested in Chrome in this upgrade. |
| Billing UI, endpoint and active metering removal | PASS | Deleted CostChart, CostLedgerPage, dashboard totals and mock token fields, pricing functions, response usage processing and cost endpoint. No background billing job found. New DB has no pricing columns. Old columns remain dormant. No cost link in browser. Operational disruption estimates remain separate. |
| Storage, volume conversion, evaporation, inflow, demand, balance, reserve, spill | PASS | test_balance, test_policy, test_runoff_and_emergency. Prior measured release is historical. Separate committed releases are additional to sector demand. |
| Seasonal forecast, scarcity, conservation, Pani Kapat, entitlements | SIMULATED | Five scenario paths and sector allocations. Local illustrative policy version and effective date. Scenarios are sensitivity bounds, not statistical intervals. |
| Maharashtra rules, entitlements, actual weather, calibrated hydrology, permit records | BLOCKED | No authoritative records, hydrological history or feed provided. Groundwater always needs verification. |
| Sensor health, pressure, flow, loss, severity, localization, false positives | SIMULATED | test_pipeline, test_transient and missing-flow test. Ranking by segment between specified boundaries, severity, loss and population. A single snapshot includes a previous reading and duration. No independent stream confirmation or hydraulic network solver. |
| Incident deduplication and post-repair checks | PASS | Repeated events reuse task. Continuing events reuse active segment. New normal readings with field flag update simulated repair status. Evidence retained even when Gemini fails. |
| Pressure and isolation guidance | PARTIAL | Only hold pressure pending engineering review. Two distinct valves and residual pressure required. No verified hydraulic setpoint or multi-valve connectivity analysis. |
| Locality consumption, excess, reuse, industrial recycling, rain capture and savings | SIMULATED | test_quality and test_constraints. User-entered baselines, eligibility and recycling rate. Only industrial substitution modeled. Rain capture is theoretical. |
| Distribution, tank levels, notices, tanker trips, facilities and routing | SIMULATED | Hospital zones first. One trip per available truck on fastest permitted path inside queue and service window. Explicit residual shortage. Same fallback tank profile per zone unless overridden. No fleet-wide optimum or live vehicle positions. |
| Traffic, repair windows, emergency access and standby | SIMULATED | Road labels from segment data. Delay comparison and restriction checks. Nearest available synthetic unit by supplied travel time. During-repair percentage can be supplied. No road geometry intersection, independent traffic monitoring or real authority notification. |
| External meters, telemetry, public safety, dispatch, official approvals, SMS | BLOCKED | Requires authenticated municipal data, sensor hardware, providers and approval authority. No actuator integration. |
| Agent tools, typed scenario input, structured handoffs and comparisons | PASS | Real SDK demonstrations plus deterministic test provider. Seven stages across six roles. Required evidence gates are fixed. Optional constraint calls are selected by Gemini. Coordinator decision must match simulator. |
| Open-ended autonomous delegation and continuous observation | NOT IMPLEMENTED | Bounded sequential workflow, initiated by officer. No background sensor polling or automatic field work. |
| Audit, review authorization, failed and unsafe plan blocking | PASS | tests/test_water.py and browser_review.py. One decision per task, officer session pseudonym, decision time, note, server checks on age and feasibility. |
| Dedicated administrator, auditor and department roles, approval expiry and overrides | PARTIAL | Citizen and shared officer access, eight-hour sessions, one-hour observation freshness, reject and resubmit. No separate named identities, automatic expired-decision record or in-flight cancellation. |
| Operational rollback or compensation | NOT IMPLEMENTED | No operational side effects to reverse. |
| Injection and resilience controls | PARTIAL | Structured fields, function allowlist and exact area, redacted invalid arguments, bounded SDK loop, provider timeouts and retries, event idempotency, six starts per minute and local circuit breaker for water. No distributed limits. Legacy public plan remains local-only and should be access-controlled before deployment. |
| Dashboard, monthly chart, scenario controls, sensor panel, investigation trace and approval | PASS | Production bundle tested with headless Chrome. Controls read backend data. Network is an endpoint schematic. Detailed evidence and policy settings use JSON. |
| Spatial pipe map, historical time series, full provenance and long-term monitoring | PARTIAL | Common timestamp, synthetic badge and explicit field units. Pressure pairs and flow boundaries, recent case register, no GIS or calibrated historical series. |

## Calculation conventions

One TMC equals 28.316846592 MCM. Tests use pytest.approx with its default tolerance. Gross storage less dead storage and reserve opens the first period. Each month adds inflow, subtracts evaporation and loss, releases commitments, protects the configured domestic floor and allocates remaining entitlement in configured order. Spill is above capacity. Usable storage is bounded at zero. Live water carries forward, including any remaining reserve. Reserve shortfalls and losses exceeding live water are recorded separately and block approval in the delayed case. Forecast evaporation uses surface km² × monthly mm × 0.001 MCM. Optional rainfall adds runoff via catchment area and runoff percentage to base inflow. Do not include the same runoff in both inputs. Delayed and drought inflows use 40% and 10%. Growth demand is 125%. Loss persists 24 hours once or 720 hours per month for unrepaired. Potential cut savings are limited by discretionary allocation and are never deducted twice.

A pressure drop alone cannot confirm leakage. Use steady readings with declared duration at least the detection window and inlet minus outlet, branches and tank filling above tolerance. Constant L/s × minutes × 0.06 gives m³. Loss range applies the configured ± tolerance. Routes use supplied times. Repair options compare one and six hours at the estimated loss rate. Delay is congestion percentage × 0.3 minutes. Score is delay plus 0.1 points per m³ lost. Urgent events exclude waiting. Escalation overrides ranking. These weights and thresholds are demo assumptions. Reuse requires permission, industrial quality, connectivity, delivery within 10 km, positive availability window and cost within budget. Rain capture assumes 80% collection.

## Files and storage

- cascade/water.py adds validated scenario inputs and calculations. cascade/operations.py provides water endpoints, coordination, deduplication, case history and safe findings. cascade/agents.py extends the existing function loop and retries. cascade/main.py integrates authenticated activity and reviews. cascade/ledger.py removes pricing and preserves execution evidence.
- Under frontend/src, App.jsx, layouts/DashboardLayout.jsx, components/common/{Sidebar,Footer}.jsx and pages/public/LandingPage.jsx update navigation. pages/gov/{WaterPage,AgentActivityPage,OverviewDashboard}.jsx, components/dashboard/{AgentCard,RecommendationCard}.jsx, context/{CascadeContext,LiveProvider}.jsx, services/dashboard.js and data/mockData.js integrate evidence and remove spend data. Removed pages/gov/CostLedgerPage.jsx and components/dashboard/CostChart.jsx.
- README.md and frontend/README.md document changes. tests/test_api.py replaces pricing assertions. Removed tests/test_ledger.py covering prices. tests/test_water.py, tests/demo_water.py, tests/browser_water.py and tests/browser_review.py add verification. Existing uncommitted Docker, civic and other frontend changes predate this upgrade.
- SQLite creates water_runs for scenario JSON, structured messages, outputs and approval eligibility, incidents for latest segment state, reviewers for officer-session fingerprints. Existing decisions, tools and task tables remain shared. No civic schema change here. Original nullable pricing fields on older calls rows are neither read nor populated. Historical audit data was not purged.
- Rollback requires the prior application snapshot and matching pre-upgrade planner volume backup. Stop Compose without -v, preserve current volumes, restore the prior backup into a separate planner volume and point the prior Compose configuration at it before starting. Do not run the old task renderer against new water tasks. No pre-upgrade backup was created in this turn. Rollback was not exercised.

## Run and reproduce

From the repository root in PowerShell with Docker Desktop running, set GEMINI_API_KEY and GOV_PASSCODE in the existing local .env. Leave the key blank for preview-only testing. Use synthetic data only. The default local officer passcode is CASCADE-GOV-2026. Keep the service bound to localhost.

```powershell
docker compose up -d --build --wait
docker compose ps
```

Go to http://127.0.0.1:5173/gov/access then Dam & water planning. Use FastAPI mode. Choose a case, compare months, edit values, recalculate, investigate and inspect the evidence. An investigation can take several minutes and incurs provider charges. The proposed action has no physical effect. To simulate repair use a newer normal reading on the same project and segment and set field_confirmed true before investigating. Use docker compose down to stop while retaining volumes.

Test setup uses Python, Chrome and Node. Use an existing environment or create .venv with python -m venv .venv. Install requirements and browser test tooling. Browser tests expect the running Compose stack. Live demonstration writes synthetic traces in the current directory and uses temporary databases.

```powershell
.venv\Scripts\python -m pip install -r requirements-dev.txt playwright
.venv\Scripts\python -m pytest tests -q --tb=short
.venv\Scripts\ruff check cascade tests
.venv\Scripts\python -m pip check
Push-Location civic-complaints-backend
..\.venv\Scripts\python -m pytest tests -q
Pop-Location
Push-Location frontend
npm.cmd ci
npm.cmd run lint
npm.cmd run build
Pop-Location
.venv\Scripts\python tests/browser_water.py
.venv\Scripts\python -m tests.browser_review
.venv\Scripts\python -m tests.demo_water
```

## Observed results

- Baseline 25 + 6 tests. Final planner 52 and civic 6 passed, zero skipped or failed. Two pricing tests retired. The first new run had one incorrect test expectation of 6.048 MCM. Corrected to 0.006048 MCM for 6,048 m³. Ruff, pip check, lint and build passed. Existing react-compiler-runtime directive warning remains nonblocking. Git reported a line-ending warning for frontend/src/services/api.js.
- browser_water uses Compose with real API previews, Chrome login, all three selections, scenario chart and malformed input. browser_review uses the production UI with temporary real FastAPI and SQLite, a test provider and empty civic lists. It checks both decisions, disabled unsafe approval, persisted notes and agent activity. Browser tests and live provider tests are separate.
- Initial concurrent trials encountered Gemini 429s in civic or reuse. See failure-trace-*.json. All returned 502 and review returned 409. Sequential runs with retries completed. Tests also inject provider failure independently at all seven stages and ensure no secret disclosure or approval.
- Dam shortage, trace-dam.json, task 0b789d68-b81e-4ded-b15a-216e47ac2801. Delayed monsoon first flags month two. Month three essential gap 1.4 MCM. Escalation, HTTP 200, approval blocked 409.
- Pipeline leak, trace-leak.json, task 9d9514d9-dfb7-4a2f-9550-596ad423c132. High suspected S2 loss, B → C, 70 L/s, 252 m³ per hour. Inspect now. The initial model explanation incorrectly claimed truck dispatch. Treat this earlier trace as failed narrative verification even though the API and simulated approval returned 200. No dispatch occurred. Water summaries now derive solely from tool evidence, with validated model choice and selected evidence key. The regression fixture deliberately returns the inaccurate phrase and verifies it stays out of the result.
- Combined case, trace-combined.json then final-trace-combined.json, task 5d7abe40-82c1-46a3-9eab-ab2884a20521. AquaPulse → civic → distribution → reuse → JalSankalp → traffic → coordinator. Simulated loss adds 0.006048 MCM in month one, two tanker trips, 0.5 MCM industrial substitution and East diversion. Now versus off-peak 252 vs 1,512 m³ and 24 vs 7.5 minutes. Essential deficit rules block both. Coordinator switched after 504, selected escalation and HTTP 409 blocked approval. The later combined trace includes optional check_constraints calls by each role, including coordinator. It predates the final evidence-only wording change.
- For every trace read run.messages chronologically for objective, references, next recipient and status. Match source_agent with activity.events (newest first) for tool arguments and exact returned values. run.evidence contains complete calculations. The input area selects the current immutable scenario. Review is an automated synthetic test in temporary storage. Provider outputs in earlier artifacts are untrusted historical evidence.

- Corrected live leak run [verified-trace-leak.json](verified-trace-leak.json), task 8318b32f-af41-46d6-b5ce-76383dcb5fb5, returned HTTP 200 and simulated review 200. The result proposes reviewing two tanker trips. It makes no claim of dispatch. The selected focus key can be null. Model explanations are not published as operational facts. The original three trials were run before the final wording and small input validation changes. The final deterministic tests and both browser tests were rerun after the fixes.

### Corrected leak handoffs

| Role | Functions actually invoked | Recipient | Result |
|---|---|---|---|
| water | aquapulse | civic-complaints | Field inspection and repair review. Suspected loss estimate 70 L/s. |
| civic-complaints | correlate, check_constraints | distribution | 3 area reports. Field verification still required. |
| distribution | distribution, check_constraints | reuse | 2 proposed tanker trips. Remaining gap 0 m³. |
| reuse | reuse, check_constraints | water | Potential industrial substitution 0.5 MCM per month. |
| water | jalsankalp, review_shortage | traffic | Demo-v1 · 0 months flagged for conservation review. |
| traffic | traffic, check_constraints | coordinator | Diversion for review via East. |
| coordinator | simulate_response, check_constraints | officer | Recommendation for review — inspect now. Request field inspection of B → C in Central and confirm the leak before isolation. Recheck pressure and flow after repair. Request traffic review of diversion via East. Preserve emergency access. Cross-check 3 area reports with field findings. Review 2 tanker trips for Central. Protect essential facilities first. Consider up to 0.500 MCM per month for permitted industrial reuse. |
