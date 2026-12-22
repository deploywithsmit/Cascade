# Public Civic Complaints Backend (FastAPI)

An unauthenticated FastAPI backend for public civic complaints featuring rolling 60-minute rate limiting, 1-hour duplicate complaint clustering, optional mock-SMS OTP verification, and CSV seed data for traffic and water complaints.

## Features

- **No Authentication**: Open public endpoints for submitting complaints and viewing clusters.
- **Database Tables** (`app/models.py`):
  - `complaints` (`id`, `area`, `category`, `description`, `photo_url`, `phone`, `device_id`, `ip`, `verified`, `created_at`)
  - `clusters` (`id`, `area`, `category`, `report_count`, `first_seen`, `last_seen`)
  - `rate_log` (`device_id`, `ip`, `timestamp`)
- **Rate Limiting** (`app/services/rate_limiter.py`): Blocks any `device_id` or `ip` that submits more than 5 complaints within a rolling 60-minute window (`429 Too Many Requests`).
- **Duplicate Clustering** (`app/services/clustering.py`): Compares `area` and `category` (case-insensitive) against clusters seen in the last 1 hour. Increments `report_count` and updates `last_seen` if matched; otherwise creates a new cluster.
- **Optional OTP Verification** (`app/services/otp.py`): Generates a 6-digit code via `POST /otp/request` (mocking SMS by returning the code in the response). Passing `otp_code` on `POST /complaints` verifies the code and marks `verified = true`; omitting it leaves `verified = false`.
- **CSV Seed Script** (`scripts/seed.py`): Loads sample `data/traffic_complaints.csv` and `data/water_complaints.csv` into the database with chronological clustering.

## Quick Start

```bash
cd civic-complaints-backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

### Seed Sample Data

```bash
python -m scripts.seed --clear
```

### Run the API Server

```bash
uvicorn app.main:app --port 8001 --reload
```

Interactive Swagger docs will be available at `http://127.0.0.1:8001/docs`.

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Health check |
| `POST` | `/otp/request` | Request a 6-digit mock-SMS OTP for a phone number |
| `POST` | `/complaints` | Submit a complaint (with rate-limit, clustering, optional OTP) |
| `GET` | `/clusters` | List clusters (optional `area`, `category`, `limit`, `offset`) |
| `GET` | `/clusters/{cluster_id}/complaints` | View a cluster and its complaints |

Additional routes support multipart uploads at `POST /complaints/with-photo`,
read-only tracking at `GET /complaints/{id}` and `GET /clusters/{id}`, and
unresolved area counts at `GET /clusters/{id}/active`. Officers use
`GET /complaints` and `PATCH /complaints/{id}/status` with a bearer token
from the planner. Set `PLANNER_URL` if it runs outside port 8000.

## Running Tests

```bash
pytest
```
