# Cascade backend upgrade and real-data handoff

## What to send first

Choose a city, reservoir and one distribution zone. A redacted CSV or JSON export and data dictionary are enough to start. Include common project, zone, node, pipe, sensor and road IDs, timestamp with UTC offset, units, calibration or quality flag, update frequency, source owner and permitted uses. No citizen identities, credentials, precise sensitive infrastructure coordinates or production control permissions are needed in chat. Keep any restricted data in an approved local location. Use a read-only integration account.

| System | API or export | Important fields |
|---|---|---|
| Reservoir operations | Water resources department or dam operator historian | Reservoir ID, stage, area–volume curve, gross/live/dead storage, capacity, reserve, inflows, releases, existing commitments and spill. Daily history across several monsoons is preferable. |
| Weather | Authorized weather or hydrology feed | Catchment rainfall, evaporation or pan readings and coefficient, runoff estimates, inflow forecast, weather station mapping and historical observations |
| Allocation and Pani Kapat | Approved policy document and monthly demand table | Effective dates, entitlement caps, domestic floors, approved sector priorities, project permissions and emergency directions |
| AquaPulse | Read-only SCADA or IoT export, ideally including known leak and normal periods | Inlet and outlet L/s, pressure in bar, baseline and previous pressure, duration, legitimate branches, storage changes, tolerances, pump and valve events, maintenance, field confirmation and repair times |
| Network | Authorized GIS export or calibrated EPANET input file | GeoJSON WGS84 lines, supply source and head, nodes, elevation, zone demands, min/max pressure, diameter, length, Hazen-Williams C, valve IDs and backup capacity. Provide alternate feeds, directions and closed links. |
| Distribution and reuse | Tank telemetry, fleet availability and treatment plant laboratory records | Zone tanks, demand profile, essential facilities, routes, tanker capacity, shifts, queues, reclaimed volume, quality, delivery infrastructure and permission by use, tariff and permit status |
| Traffic and emergency | Read-only traffic, road works and resource availability feed | Road IDs, speeds, congestion history, closures, travel times, emergency restrictions and available units by capability. Actual dispatch requires a separate approved integration. |
| Civic and identity | Existing complaint feed or municipality system, OTP provider, staff directory | Anonymized category, zone, timestamps, status, approved SMS templates and provider sandbox, identity provider metadata and role mapping |

For each API provide the documentation link, sandbox base URL, sample response and error, authentication type, available read scopes, pagination, rate limits, data retention and network restrictions. Use a local secret store for credentials. Confirm whether any fields may be sent to Gemini. Observations are currently isolated from model prompts.

## Local access and lifecycle

Start from the repository root with `docker compose up -d --build --wait`. Base URL is http://127.0.0.1:5173/api and the API contract is at /api/docs. Server changes only. The original sign-in form still submits a passcode. Without CASCADE_ACCOUNTS the local demo uses GOV_PASSCODE as the local-officer identity. Set CASCADE_ACCOUNTS in the root .env to a single-quoted JSON object mapping distinct user IDs to objects with role and passcode keys. Use separate random passcodes of at least 12 characters. Named configuration replaces the demo account. Restart Compose after changes. No identity provider or account directory is bundled.

- auditor reads evidence and audit history
- operator also ingests and starts analyses
- officer also reviews, cancels and changes civic status
- administrator can additionally withdraw an approved recommendation

POST /auth/gov-access with a passcode and use the returned token as a Bearer header. POST /plan requires authorization and supports an Idempotency-Key UUID header. Water investigations retain their event UUID. GET /audit returns decision and intervention history. POST /tasks/{task_id}/intervention takes an action of cancel or withdraw and a nonempty reason. Cancellation stops further model turns and prevents finalization. A provider request already sent can finish. Withdrawal removes the recommendation from public eligibility and retains its audit record. It cannot reverse physical work. Unsafe options cannot be forced through. Submit revised evidence as a new task. Pending review expires after one hour from completion or an earlier water observation deadline. Sweep runs every 30 seconds and before decisions. Session tokens remain process-local. Quotas and the provider circuit breaker use the shared planner SQLite file. Multi-host deployment needs shared identity/session and database infrastructure.

## Observation API

POST /water/readings accepts a readings array of 1–100 records. Use a stable UUID per sample, origin observed or synthetic, observation timestamp with zone, project, source, quality, pressure_unit bar, flow_unit L/s, threshold_bar, major_lps, window_min and segment. See [synthetic example](examples/readings.json). Replace the timestamp for a fresh test and use new IDs for new observations. A repeated identical record is ignored and conflicting IDs reject the batch. Observed context must explicitly include baseline, previous pressure, elapsed minutes, operating state, branch flow, tank filling and tolerance. The sender attests to provenance. The server cannot verify sensor ownership or calibration.

GET /water/readings?project=Pilot&origin=synthetic returns newest first, with optional sensor, since, limit and offset. GET /water/network?project=Pilot&origin=synthetic returns a GeoJSON FeatureCollection of the latest samples. Missing geometry remains null. The API computes suspected loss and quality flags from supplied measurement context. Older than one hour is stale. Storage is append-only. Plan retention and backups before ingesting high-frequency data. No real feeds are connected. The current planning workflow remains synthetic. No automatic model calls, infrastructure controls or field notifications occur on ingestion.

POST /water/preview uses the existing scenario contract. Network screening closes all valves associated with the suspected segments, including shared valves, checks reachability and backup supply, sums downstream demand and estimates steady-state head loss using Hazen-Williams in SI units. The pressure margin is bounded by the configured reduction limit. Disconnected zones require explicit backup pressure and capacity. Missing parameters and non-radial layouts block isolation. This is a screening model for single-source trees. Looped mains, pump curves, transients, fire flow and calibrated live operating limits require utility engineering data and independent hydraulic validation. No setpoints are issued.

## Verification

Run `.venv\Scripts\python -m pytest tests -q` at root and `..\.venv\Scripts\python -m pytest tests -q` from civic-complaints-backend. The new tests cover roles, in-flight cancellation, expiry, withdrawal, graph constraints, GIS output, duplicate and stale observations, request replay and untrusted objectives. The browser scripts in tests use the unchanged frontend. Run browser_review as a module. The test provider exercises the SDK contract without real inference. Earlier real Gemini traces in VERIFICATION.md predate these backend changes.

## Incident savings feed

Set SAVINGS_FEED_URL in the root .env to a trusted HTTPS JSON endpoint and recreate the API container. Use a public URL without credentials (the URL is stored in SQLite). Example format only, replace the timestamp with the actual source date and values with audited rates.

```json
{"city":"Pune","currency":"INR","as_of":"2026-12-20T00:00:00+05:30","rates":{"water_rs_m3":12,"immediate_rs":25000}}
```

Send one or more numeric fields from Rates in cascade/savings.py. Use INR per cubic metre, per person per percentage point per hour for supply, per congestion percentage point per hour for traffic, per complaint per hour, per severity point or per repair. Use hours for the baseline and a fraction for residual damage. Use a common source date for all supplied rates. Never renew the timestamp without checking the underlying figures.

The API checks on startup when due and every 24 hours after success, retrying hourly on errors. It accepts data up to 30 days old. Missing rates use simulation defaults. New twin incidents snapshot the values. Existing estimates and the standalone severity calculator are unchanged.
