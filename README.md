<div align="center">

<img src="frontend/public/logo.png" alt="JalDrishti logo" width="96">

# 💧 JalDrishti — Water Quality Monitoring & Early Warning System

**Clean Water, Safer Tomorrow**

Multi-parameter drinking water monitoring for Indore supply points, evaluated against
**BIS IS 10500:2012** reference tiers, with debounced advisories and rule-based probable-cause screening.

<br>

[![Node.js](https://img.shields.io/badge/Node.js-20_LTS-339933?logo=node.js)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-000000?logo=express)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-8-47A248?logo=mongodb)](https://www.mongodb.com/)
[![Mongoose](https://img.shields.io/badge/Mongoose-8-880000?logo=mongoose)](https://mongoosejs.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite)](https://vitejs.dev/)
[![Tailwind](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss)](https://tailwindcss.com/)
[![Recharts](https://img.shields.io/badge/Recharts-3-22c55e?logo=apacheecharts)](https://recharts.org/)
[![Leaflet](https://img.shields.io/badge/Leaflet-OSM-199900?logo=leaflet)](https://leafletjs.com/)
[![JWT](https://img.shields.io/badge/Auth-JWT%20%2B%20OAuth-000000?logo=jsonwebtokens)](https://jwt.io/)
[![Simulator](https://img.shields.io/badge/Telemetry-Backend_Simulator-0284C7)](#-backend-water-simulator)
[![Tests](https://img.shields.io/badge/Automated_Tests-21_Suites-0284C7)](#-testing)
[![License](https://img.shields.io/badge/License-Academic-blue)](#-license)

</div>

<br>

> ### 🧪 Prototype status
> The inline ESP32-S3 probe fleet is the **designed architecture**. **The current prototype uses a software
> simulator in place of physical sensors.** Every reading, status and alert is produced by the backend's
> rule-based water model — the browser never invents data. One quiet **“Source: Simulator”** chip marks
> this in the interface, and every CSV export carries a `Source` column.

<br>

## 📇 Table of Contents

| | Section | | Section |
|:-:|:--|:-:|:--|
| 🖥️ | [Screens](#-screens) | ⚡ | [Quick start](#-quick-start) |
| 🏗️ | [Architecture](#-architecture) | 📁 | [Project structure](#-project-structure) |
| 🚦 | [Status rules](#-status-rules) | 🔌 | [API surface](#-api-surface) |
| 🌊 | [Backend water simulator](#-backend-water-simulator) | 🔑 | [Environment variables](#-environment-variables) |
| 🧭 | [Probable-cause engine](#-probable-cause-insight-engine) | 🧪 | [Testing](#-testing) |
| ✨ | [Features](#-features) | 🔩 | [Hardware](#-hardware) |
| 🎓 | [Academic context](#-academic-context) | ⚖️ | [License](#-license) |

<br>

## 🖥️ Screens

**🏠 Home** — hero, live network overview (four supply-point cards + one turbidity chart with the dashed
limit line), how-it-works architecture walkthrough, contact form. FAQ, privacy and terms live on their
own routes (`/faq`, `/privacy`, `/terms`).

<img src="docs/assets/home-preview.svg" alt="Home page preview — hero and network overview card" width="880">

<br>

**📊 Dashboard** — Citizen and Admin portals render the same server-computed data:

| | | |
|:-|:-|:-|
| **1 · Status line** | Overall status word, *“Updated 12 s ago”*, source chip | one quiet provenance mark |
| **2 · Station cards** | Four supply points: status word + dot, turbidity sparkline, click to select | probe-fault strip when a sensor freezes |
| **3 · Readings** | pH / turbidity / TDS / temperature with unit on one line, limit underneath | 600 ms highlight on value change |
| **4 · One chart** | Parameter tabs, 24 h / 7 d / 30 d, shaded Safe band, dashed limit line, event shading | no dual axis, no donut |
| **5 · Alerts** | Active alerts with per-station probable cause, or *“No active alerts”* | admin Trigger-event menu (rain / discharge) |

<img src="docs/assets/dashboard-preview.svg" alt="Dashboard preview — status line, station cards, readings, chart, insight and alerts" width="880">

<br>

**🔀 Data pipeline** — one truth path for device and simulator telemetry feeding the threshold engine,
the impurity inference engine and the alert lifecycle before any surface renders a value.

<img src="docs/assets/simulator-pipeline.svg" alt="Device and simulator data pipeline diagram" width="880">

<br>

**📷 Field imagery** used across the interface — the hero shoreline and the inline pipeline context:

<p align="center">
  <img src="frontend/public/images/hero-water.jpg" alt="Hero water photograph" width="410">
  &nbsp; &nbsp;
  <img src="frontend/public/images/pipeline-water.png" alt="Pipeline water photograph" width="410">
</p>

<br>

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Sources["Telemetry sources"]
        DEV["🔧 ESP32-S3 inline probe<br/>pH · turbidity · TDS · temp<br/>x-device-key auth"]
        SIM["🌊 Backend water simulator<br/>AR(1) model + rain/discharge events<br/>1 reading / minute / station"]
    end

    API["⚡ Express ingestion API<br/>validation · rate limits · source tag"]
    DB[("🍃 MongoDB via Mongoose<br/>Reading · Alert · Threshold ·<br/>SimState · Notification")]

    TH["🚦 Threshold engine<br/>Safe / Caution / Unsafe"]
    INF["🧭 Impurity inference engine<br/>probable causes + lab-test hints"]
    AL["🔔 Alert lifecycle<br/>3-reading confirmation · dedupe · resolve"]

    UI["🖥️ React 18 + Vite SPA<br/>Home · Dashboard · Trends · Map<br/>Alerts · Reports · Devices"]

    DEV --> API
    SIM --> API
    API --> DB
    API --> TH
    TH --> AL
    AL -->|"SMS + app notifications<br/>'Possible cause: …'"| DB
    API --> INF
    DB -->|"history + bucketed aggregation"| UI
    TH -->|"server-computed statuses"| UI
    INF -->|"Water insight card"| UI
```

**Alert lifecycle** — a breach opens only after three consecutive agreeing readings, so rain transients
don't flicker alerts:

```mermaid
sequenceDiagram
    participant S as Simulator / Device
    participant R as Reading store
    participant T as Threshold engine
    participant A as Alert lifecycle
    participant N as Notifications

    S->>R: persist reading (source: simulator|device)
    R->>T: evaluate pH · turbidity · TDS · temp
    T->>A: Safe | Caution | Unsafe per parameter
    A->>A: confirm breach across last 3 readings
    alt breach confirmed
        A->>N: create Alert + append probable cause
        N-->>N: SMS (mock/twilio/fast2sms) + dashboard record
    else value back inside limits
        A->>A: resolve active alert
    end
```

**🧰 Tech stack** — Node.js 20 · Express 4 · MongoDB 8 + Mongoose · JWT + bcrypt + Google OAuth 2.0 ·
React 18 · Vite 5 · Tailwind CSS 3 · Recharts · Leaflet/OpenStreetMap · Helmet + CORS allowlist +
express-rate-limit.

<br>

## 🚦 Status rules

Statuses are words only — **Safe**, **Caution**, **Unsafe** (plus **Offline** for a station) — and they
are computed by the backend for every reading, never guessed in the browser.

<img src="docs/assets/status-bands.svg" alt="Status bands for pH, turbidity, TDS and temperature" width="880">

| Parameter | ✅ Safe | ⚠️ Caution | 🛑 Unsafe |
|---|---|---|---|
| **pH** | 6.5 – 8.5 | — | outside 6.5 – 8.5 |
| **Turbidity** | ≤ 1 NTU | > 1 and ≤ 5 NTU | > 5 NTU |
| **TDS** | ≤ 500 mg/L | > 500 and ≤ 2000 mg/L | > 2000 mg/L |
| **Temperature** | 10 – 40 °C *(project operating range)* | — | outside 10 – 40 °C |

Turbidity and TDS use the IS 10500:2012 acceptable and permissible tiers; temperature is a project
operating limit, not an IS 10500 clause. Dissolved oxygen is intentionally absent — the designed probe
set measures exactly four parameters. Stations are named as **supply points** (for example *Station 3:
Khan River area supply point*) because IS 10500 is a drinking water standard, not a river or lake standard.

<br>

## 🌊 Backend water simulator

Physical probes are not available for this academic phase, so the backend generates the telemetry.

| Component | File | What it does |
|---|---|---|
| **Pure water model** | `backend/src/simulator/waterModel.js` | Per-station baselines for pH, turbidity, TDS and temperature; AR(1) wander pulled back to its mean; diurnal pH cycle peaking 15:00 IST; seasonal temperature curve; stochastic **rain** and **discharge** events (rain is 10× likelier in the June–September monsoon). Discharge pushes pH down and TDS up — the chemistry the inference engine screens for. |
| **Ticker** | `backend/src/simulator/simulatorService.js` | One tick per minute per supply point, up to 24 h catch-up after the server sleeps, state persisted in `SimState` so series continue across restarts, and a 30-day TTL retiring simulated readings automatically. |
| **Confirmation filter** | `backend/src/simulator/confirm.js` | An alert opens or closes only when the last three readings agree — no flicker. |
| **Demo events** | `POST /api/simulator/event` | Admins queue a rain or discharge event; the chart shades the affected window and the Water insight card updates as the pattern develops. |
| **History aggregation** | `sensorController.getHistoricalReadings` | 24 h / 7 d / 30 d windows are averaged server-side into at most 300 MongoDB time buckets, so long-range charts stay fast and bounded. |

<br>

## 🧭 Probable-cause insight engine

`backend/src/inference/impurityEngine.js` ranks **probable cause categories** — never a specific
chemical, metal or bacterium — from the pattern of the four parameters. It is a rule-based screening
aid that has **not been validated on real water samples**.

| Step | Behaviour |
|---|---|
| **1 · Data quality first** | Frozen readings, a pH jump over 1.5, or a threefold TDS change return *“Possible probe fault”*, raise an amber **Check sensor** strip on the station card, and suppress alerts for that reading. |
| **2 · Features** | Each reading is compared with the station's own 24-hour median and with 30 minutes earlier: level, change from normal, speed of change, and time of day. |
| **3 · Soft scores** | Every feature becomes a 0–1 score; gated weighted rules produce a capped score (sewage is capped at 0.70 because its evidence is indirect). |
| **4 · Output** | Up to three hypotheses with a confidence word (**Possible / Likely / Strong indication**), supporting evidence and a suggested laboratory test. Reports and CSV add `Probable Cause` and `Confidence` columns; notification messages append *“Possible cause: … Confirm with a lab test.”* |

<br>

## ✨ Features

| Module | What it does |
|--------|--------------|
| 🔌 **Telemetry ingestion** | Validated HTTP/JSON readings from the ESP32 fleet with per-node device-key authentication (`x-device-key`), physical-range checks and rate limits |
| 📡 **Blynk webhook** | Secret-header-authenticated (`X-Webhook-Secret`, constant-time compared) ingestion path for the ready-made appliance flow |
| 🌊 **Water simulator** | Rule-based AR(1) model with monsoon-aware rain and discharge events, per-minute ticks, persisted state, 24 h catch-up, 30-day TTL |
| 🚦 **Threshold engine** | Safe / Caution / Unsafe evaluation against configurable IS 10500:2012 reference bands, computed server-side for every reading |
| 🔔 **Alert lifecycle** | Three-reading confirmation, deduplication, automatic resolution on recovery, breach counters and admin acknowledgement |
| 📨 **Notifications** | Pluggable SMS gateway (mock / Twilio / Fast2SMS) plus dashboard records; alert messages append the current probable cause |
| 🧭 **Impurity engine** | Ranked probable-cause categories with evidence, confidence wording and lab-test guidance; probe-fault guard |
| 🏠 **Public overview API** | Unauthenticated read-only station snapshot (latest reading, statuses, events, history, cached insight) powering the home page |
| 📊 **Dashboards** | Citizen and Admin portals on the same server-computed data: status line, station cards with sparklines, tabbed parameter chart with Safe band and limit lines, active-alert feed |
| 📈 **Trends & reports** | Bucketed 24 h / 7 d / 30 d history charts; readings and alert reports in JSON and RFC 4180 CSV with `Source`, `Probable Cause` and `Confidence` columns |
| 🗺️ **Station map** | Leaflet/OpenStreetMap view of the four supply points with Safe/Caution/Unsafe/Offline markers |
| 🔩 **Devices page** | Station registry with admin CRUD, random per-seed device keys, claim-code verification and operational status management |
| 🖼️ **AI image screening** | Gemini Vision photo classification (Clear / Murky / Non-water) with an honest empty state until a real upload exists |
| 🔐 **Auth & RBAC** | Email/password + Google OAuth 2.0, JWT sessions, Admin/Citizen roles; password-free demo login removed |
| 🛡️ **Security baseline** | Helmet headers, CORS origin allowlist, auth/API rate limits, 10 kb body caps, sanitized errors, CSV formula-injection defence |

<br>

## ⚡ Quick start

### ✅ Prerequisites

| Requirement | Notes |
|---|---|
| [![Node](https://img.shields.io/badge/Node.js-20_LTS-339933?logo=node.js)](https://nodejs.org/) | Node 20 LTS or later |
| [![MongoDB](https://img.shields.io/badge/MongoDB-8-47A248?logo=mongodb)](https://www.mongodb.com/) | Local or Atlas — or `npm run db:local` for a dev database |
| ![Git](https://img.shields.io/badge/Git-2.x-F05032?logo=git) | Any recent build |

### 1️⃣ Clone & install

```bash
git clone https://github.com/Anikesh-Jain/JalDrishti.git
cd JalDrishti

# Backend dependencies
cd backend  && npm install && cd ..

# Frontend dependencies
cd frontend && npm install && cd ..
```

### 2️⃣ Configure the environment

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` — the essentials:

| Variable | Purpose |
|----------|---------|
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | JWT signing secret — **hard failure in production** if missing or left at the default |
| `INITIAL_ADMIN_PASSWORD` | Required by the seeder; no default admin password exists |
| `SIMULATOR_ENABLED` | `true` starts the backend water simulator with the server |
| `BLYNK_WEBHOOK_SECRET` | Shared secret for the Blynk webhook (constant-time compared) |
| `CLIENT_URL` | CORS origin allowlist (comma-separated); no wildcard `*.vercel.app` allowance |

The full annotated list lives in [`backend/.env.example`](backend/.env.example).

### 3️⃣ Seed the baseline

```bash
# Thresholds (incl. TDS permissible max 2000), the four supply-point nodes,
# and the admin account. Device keys are generated randomly and stored hashed —
# never committed. No readings or alerts are fabricated by the seeder.
INITIAL_ADMIN_PASSWORD='choose-a-strong-password' npm run seed

# Optional: provision an additional admin interactively
node scripts/provision_admin.js
```

### 4️⃣ Run

```bash
npm run dev:backend    # Express API + simulator ticker → http://localhost:5000
npm run dev:frontend   # Vite dev server             → http://localhost:5173
```

| Surface | URL |
|---|---|
| Frontend app | `http://localhost:5173` |
| Backend API | `http://localhost:5000` |
| Health check | `http://localhost:5000/health` |

With `SIMULATOR_ENABLED=true`, the simulator starts with the server and backfills up to 24 h of
readings — dashboards are populated on first load and values refresh every minute, surviving page
reloads.

### 5️⃣ Test & build

```bash
npm test        # 21 automated suites (see Testing below)
npm run build   # frontend production bundle in frontend/dist
```

<br>

## 📁 Project structure

```
JalDrishti/
├── backend/
│   ├── server.js                    # Server entry: DB connect, listen, start simulator
│   └── src/
│       ├── app.js                   # Express app, CORS allowlist, route mounting
│       ├── config/                  # env validation (throws in prod), DB connection
│       ├── controllers/             # auth, sensor, alerts, reports, hardware, …
│       ├── inference/               # impurityEngine.js — probable-cause screening
│       ├── middleware/              # auth, RBAC, device auth, rate limits, errors
│       ├── models/                  # User, SensorNode, Reading, Threshold, Alert,
│       │                             # Notification, ImageCheck, ContactInquiry, SimState
│       ├── routes/                  # REST routes incl. publicRoutes, simulatorRoutes
│       ├── services/                # thresholds, alerts, notifications, SMS, screening
│       ├── simulator/               # waterModel, simulatorService, confirm
│       ├── utils/                   # JWT, passwords, device keys (SHA-256 + bcrypt)
│       └── validators/              # sensor / threshold / notification payloads
├── frontend/
│   ├── public/images/               # hero, pipeline and sample photography
│   └── src/
│       ├── components/              # dashboard/, insight/, common/, charts/, map/, …
│       ├── context/                 # AuthContext, AlertContext
│       ├── hooks/                   # useStations, useLiveMonitoring, useReports, …
│       ├── layouts/                 # Sidebar, Header (source chip), Footer, shells
│       ├── pages/                   # Home, FAQ/Privacy/Terms, dashboards, trends,
│       │                             # map, alerts, reports, devices, screening
│       └── services/api.js          # typed API client (public, simulator, …)
├── firmware/
│   ├── JalDrishti_ESP32_ReadyMade.ino   # ESP32-S3 firmware (device key placeholder)
│   └── README.md                        # hardware specification & setup guide
├── scripts/                         # seed, provision admin, local DB, maintenance
├── tests/                           # 21 automated suites + shared test context
├── docs/                            # implementation plan/decisions, security audit,
│                                     # testing notes, and the SVG previews above
└── package.json                     # workspace scripts
```

<br>

## 🔌 API surface

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/health` | Public | Service and database health check |
| `GET` | `/api/public/overview` | Public | Read-only station snapshot: latest reading, parameter statuses, events, history, cached insight |
| `POST` | `/api/auth/register` | Public | Citizen registration (8+ character password) |
| `POST` | `/api/auth/login` | Public | Email/password login → JWT |
| `POST` | `/api/auth/google` | Public | Google OAuth 2.0 ID-token login |
| `GET` | `/api/auth/me` | JWT | Current profile |
| `POST` | `/api/sensor/readings` | Device key | Ingest validated telemetry (`source: device`) |
| `POST` | `/api/hardware/blynk-webhook` | `X-Webhook-Secret` | Blynk webhook ingestion with constant-time secret check |
| `GET` | `/api/sensor/readings/latest` | JWT | Latest reading with server-computed statuses |
| `GET` | `/api/sensor/readings/history?range=24h\|7d\|30d` | JWT | Bucketed (≤ 300 buckets) aggregated history |
| `GET` | `/api/sensor/nodes` | JWT | Supply-point registry for the map |
| `GET` · `PUT` | `/api/thresholds`, `/api/thresholds/:parameter` | Admin | Reference-band configuration |
| `GET` | `/api/alerts` · `/active` · `/history` · `/:id` | JWT | Alert feeds and detail (`PATCH /:id/ack` for admins) |
| `POST` | `/api/simulator/event` | Admin | Queue a rain or discharge demo event (HTTP 202) |
| `GET` | `/api/reports/readings` · `/alerts` | JWT | JSON and RFC 4180 CSV reports with Source / Probable Cause / Confidence |
| `POST` | `/api/image-checks/screen` | JWT | Gemini Vision water-photo screening |
| `GET` | `/api/notifications` · `/config` | JWT / Admin | Notification audit log and SMS configuration |
| `POST` | `/api/hardware/claim` | JWT | Claim a device with its physical claim code — no universal fallback |
| `POST` | `/api/contact` | Public | Contact inquiry submission |

<br>

## 🔑 Environment variables

<details>
<summary><b>Full annotated list</b> — see <a href="backend/.env.example"><code>backend/.env.example</code></a></summary>

| Variable | Purpose |
|----------|---------|
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | JWT signing secret — production hard-fails on missing/default |
| `JWT_EXPIRES_IN` | Session lifetime (default `24h`) |
| `SIMULATOR_ENABLED` | `true` starts the backend water simulator |
| `INITIAL_ADMIN_PASSWORD` | Required by the seeder; citizens seed with random passwords |
| `BLYNK_WEBHOOK_SECRET` | Shared secret for the Blynk webhook |
| `CLIENT_URL` | CORS origin allowlist (comma-separated) |
| `GOOGLE_CLIENT_ID` / `ADMIN_EMAIL` | Google OAuth client and server-verified admin recognition |
| `SMS_PROVIDER` | `mock` / `twilio` / `fast2sms` (+ `SMS_API_KEY`, `SMS_RECIPIENT`) |
| `GEMINI_API_KEY` | Gemini Vision key for image screening |
| `ALERT_DEBOUNCE_WINDOW_MS` | Alert deduplication window |
| `RATE_LIMIT_*`, `BODY_LIMIT` | Rate-limit windows and body-size caps |

</details>

<br>

## 🧪 Testing

`npm test` executes the consolidated runner (`tests/runner.js`) against an isolated `jaldrishti_test`
database. **21 suites** cover:

| Suite family | Suites |
|---|---|
| Identity & access | Authentication · RBAC · User management |
| Telemetry & engine | Sensor ingestion · Thresholds (incl. Caution band) · Alerts · Notifications · History · Alert history |
| Simulator & insight | **Probable-cause inference** (12 scenarios + frozen-sensor/pH-jump guards) · **Simulator & public overview** (model ranges, tick persistence, bucketed history, event authorization) |
| Surfaces & exports | Map nodes · Reports & CSV · Admin settings · AI screening · Frontend routing & bundle |
| Assurance | Security regression (webhook secret, CORS, rate limits, error sanitization) · API contract · Full integration · Contact inquiries · Hardware claiming |

<br>

## 🔩 Hardware

The designed appliance is a factory-sealed ESP32-S3 inline pipeline monitor — no citizen-assembled
electronics — measuring exactly the four monitored parameters:

| Probe | Component |
|---|---|
| **pH** | Analog glass electrode with ADS1115 ADC |
| **Turbidity** | Infrared nephelometric module |
| **TDS** | Dual-probe conductivity sensor |
| **Temperature** | DS18B20 waterproof digital probe |

Device keys are generated per seed as random 24-byte hex values and stored only as hashes; the firmware
sketch carries a placeholder instead of any real key. Claiming requires the physical claim code — there
is no universal fallback. Full specifications and the flashing procedure live in
[`firmware/README.md`](firmware/README.md).

<br>

## 🎓 Academic context

| Detail | Value |
|--------|-------|
| **Course** | CS508 — Minor Project I |
| **Session** | July – December 2026 |
| **Institution** | Acropolis Institute of Technology and Research, Indore, MP |
| **Team** | Group 2 |

<br>

## ⚖️ License

Developed for academic purposes as part of a university minor project. All rights reserved.

<br>

---

> ⚠️ **Disclaimer.** JalDrishti is an academic screening prototype. The current prototype uses a software
> simulator in place of physical sensors, and the probable-cause engine is rule-based and unvalidated on
> real water samples. Readings, statuses and insights are advisory only and cannot confirm that water is
> safe to drink — confirm any advisory with an accredited laboratory test.
