# CASCADE — Agentic Urban Dependency Engine

**Tagline:** *Fix One Problem Without Breaking Another.*

CASCADE is a responsive Smart City Control Room and Public Citizen Portal connecting **Traffic Management**, **Water Management**, and **Civic Complaints** through coordinated multi-agent dependency analysis.

## Tech Stack
- React 19 + Vite + Tailwind CSS v4
- React Router DOM
- React Flow (`@xyflow/react`) for interactive service dependency graphs
- Lucide React + Radix UI primitives (`Dialog`, `Tabs`, `Slot`)
- Axios client for the planning and civic APIs

## Getting Started
```bash
npm ci
npm run dev
```

The default mode uses the live backends. See the [root guide](../README.md)
for Docker and local port settings. Vite uses the same gateway paths as Docker.
Settings can change the gateway origin or switch to demo data. Mode changes
require a new control-room session. Use `VITE_USE_MOCK=true` to default to
demo mode for a fresh browser.

## Demo Access
- **Public Citizen Portal:** `/` (no account required; the live service returns a mock SMS code. Offline demo OTP is `482910`)
- **Government Control Room:** `/gov/access` (demo passcode: `CASCADE-GOV-2026`)
