# SOC Triage AI

An AI-assisted Security Operations Center (SOC) alert triage platform. It ingests
security alerts from multiple sources (Wazuh, ArcSight, or generic JSON), normalizes
them into a single schema, runs an LLM (via Groq) to classify and enrich each alert
with MITRE ATT&CK context and recommended actions, and presents everything in a
real-time dashboard.

Built entirely on a **free stack**: Wazuh, Groq, MongoDB Atlas free tier, Vercel, and Render.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Get a Free Groq API Key](#get-a-free-groq-api-key)
- [Get a Free MongoDB Atlas URI](#get-a-free-mongodb-atlas-uri)
- [Local Setup](#local-setup)
- [Environment Variables](#environment-variables)
- [API Endpoints](#api-endpoints)
- [Deployment](#deployment)
- [Optional: Run Wazuh Locally](#optional-run-wazuh-locally)

---

## Features

- Multi-source alert normalization (Wazuh, ArcSight, generic JSON)
- AI triage: summary, classification, confidence, risk, recommendations, MITRE mapping
- Real-time updates over Socket.io
- Deduplication via fingerprinting (10-minute window)
- Dashboard with filters, stats, and a live alert feed
- Analytics charts (severity, classification, 7-day trend, status)
- PDF + JSON reporting
- Analyst workflow: status, notes, and AI feedback (correct/incorrect)

## Tech Stack

| Layer    | Technologies |
| -------- | ------------ |
| Frontend | React, Vite, React Router, Tailwind CSS v3, Axios, Recharts, Lucide, Socket.io-client |
| Backend  | Node.js, Express (ESM), Mongoose, Socket.io, Groq SDK, PDFKit, dotenv, cors, axios |
| Data/AI  | MongoDB Atlas, Groq (llama-3.3-70b-versatile), Wazuh |

## Project Structure

```
soc-triage-ai/
├── backend/
│   ├── src/
│   │   ├── models/        # Mongoose schemas (Alert)
│   │   ├── normalizer/    # Source-format normalization
│   │   ├── services/      # Groq AI triage service
│   │   ├── routes/        # alerts, triage, wazuh, reports
│   │   ├── data/          # sample-alerts.json
│   │   ├── index.js       # Express + Socket.io server
│   │   └── seed.js        # DB seeding script
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/    # Layout
│   │   ├── pages/         # Dashboard, AlertDetail, Analytics, Reports, Wazuh
│   │   ├── hooks/         # useSocket
│   │   └── utils/         # api, colors
│   ├── package.json
│   └── .env.example
└── README.md
```

## Prerequisites

- Node.js 18+ and npm
- A free MongoDB Atlas account
- A free Groq account
- (Optional) Docker, to run Wazuh locally

---

## Get a Free Groq API Key

Groq offers a generous free tier with very fast inference.

1. Go to <https://console.groq.com> and sign up (Google/GitHub or email).
2. In the console, open **API Keys** in the left sidebar.
3. Click **Create API Key**, give it a name (e.g. `soc-triage`), and copy the key.
4. Paste it into `backend/.env` as `GROQ_API_KEY`.

> The key is shown only once — copy it immediately. The default model used is
> `llama-3.3-70b-versatile`.

## Get a Free MongoDB Atlas URI

1. Go to <https://www.mongodb.com/cloud/atlas/register> and sign up.
2. Create a project, then **Build a Database** and choose the **M0 (Free)** tier.
3. Pick a cloud provider/region and create the cluster.
4. **Database Access** → *Add New Database User* (username + password). Save these.
5. **Network Access** → *Add IP Address* → **Allow Access from Anywhere** (`0.0.0.0/0`)
   for development (restrict this in production).
6. **Database** → **Connect** → **Drivers** → copy the connection string. It looks like:

   ```
   mongodb+srv://<user>:<pass>@cluster.mongodb.net/soc-triage
   ```

7. Replace `<user>` and `<pass>`, add the database name `soc-triage`, and paste it
   into `backend/.env` as `MONGO_URI`.

---

## Local Setup

This repo is an npm **workspaces** monorepo. You can install everything from the
root, or work in each folder individually.

### Quick start (from repo root)

```bash
npm install            # installs both backend and frontend workspaces
# create both .env files (see below), then:
npm run seed           # seed the database (runs in the backend workspace)
npm run dev            # starts backend + frontend together
```

> `npm install` **must be run from the `soc-triage-ai/` root** (or inside a specific
> workspace). Running it in a folder with no `package.json` causes an `ENOENT` error.

Root scripts: `npm run dev`, `npm run dev:backend`, `npm run dev:frontend`,
`npm run build`, `npm run start`, `npm run seed`.

You still need to create the two `.env` files described below.

### Backend

```bash
cd backend
cp .env.example .env      # Windows: copy .env.example .env
# edit .env and fill in MONGO_URI and GROQ_API_KEY
npm install
npm run seed              # populates the DB with 10 sample alerts (AI-triaged)
npm run dev               # starts the API on http://localhost:5000
```

### Frontend

```bash
cd frontend
cp .env.example .env      # Windows: copy .env.example .env
npm install
npm run dev               # starts the app on http://localhost:5173
```

Open <http://localhost:5173>. If the dashboard is empty, run `npm run seed` in the
backend folder to populate sample data.

---

## Environment Variables

### `backend/.env`

| Variable         | Description                                  |
| ---------------- | -------------------------------------------- |
| `MONGO_URI`      | MongoDB Atlas connection string              |
| `GROQ_API_KEY`   | Groq API key for AI inference                |
| `WAZUH_API_URL`  | Wazuh manager API base URL (optional)        |
| `WAZUH_USER`     | Wazuh API username (optional)                |
| `WAZUH_PASSWORD` | Wazuh API password (optional)                |
| `PORT`           | Backend server port (default `5000`)         |

### `frontend/.env`

| Variable          | Description                              |
| ----------------- | ---------------------------------------- |
| `VITE_API_URL`    | Base URL for the backend REST API        |
| `VITE_SOCKET_URL` | Base URL for the Socket.io server        |

---

## API Endpoints

Base URL: `http://localhost:5000`

| Method | Endpoint                  | Description |
| ------ | ------------------------- | ----------- |
| GET    | `/health`                 | Health check — returns `{ status: "ok" }` |
| GET    | `/api/alerts`             | List alerts. Query: `severity`, `status`, `classification`, `search`, `limit`, `page` |
| GET    | `/api/alerts/stats`       | Counts by severity, classification, status + 7-day trend |
| GET    | `/api/alerts/:id`         | Get a single alert |
| PATCH  | `/api/alerts/:id`         | Update `status`, `analyst_notes`, `analyst_feedback`, `assigned_to` |
| POST   | `/api/triage`             | Normalize → dedup → AI triage → save → emit a single alert |
| POST   | `/api/triage/bulk`        | Same pipeline for an array of alerts |
| GET    | `/api/wazuh/status`       | Test Wazuh API connection / obtain JWT |
| GET    | `/api/wazuh/alerts`       | Pull alerts from Wazuh, normalize + triage each |
| GET    | `/api/reports/summary`    | JSON summary: total, byClassification, bySeverity, topSources |
| GET    | `/api/reports/pdf`        | Generate and stream a PDF report |

### Socket.io events

| Event             | Payload | Description |
| ----------------- | ------- | ----------- |
| `alert:new`       | Alert   | A newly triaged alert was created |
| `alert:updated`   | Alert   | An alert was updated by an analyst |
| `alert:duplicate` | Alert   | A duplicate alert bumped `duplicate_count` |

---

## Deployment

### Backend → Render (free)

1. Push the repo to GitHub.
2. On <https://render.com>, create a **New Web Service** and connect your repo.
3. Configure:
   - **Root Directory**: `backend`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Free
4. Add environment variables (**Environment** tab): `MONGO_URI`, `GROQ_API_KEY`,
   `PORT` (Render sets `PORT` automatically, but the app reads it either way), and
   the optional `WAZUH_*` values.
5. In MongoDB Atlas **Network Access**, allow Render's outbound IPs (or `0.0.0.0/0`).
6. Deploy. Note the public URL, e.g. `https://soc-triage-ai.onrender.com`.

> Free Render services sleep after inactivity; the first request after idle may be slow.

### Frontend → Vercel (free)

1. On <https://vercel.com>, **Add New Project** and import the same repo.
2. Configure:
   - **Root Directory**: `frontend`
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add environment variables pointing at your Render backend:
   - `VITE_API_URL=https://soc-triage-ai.onrender.com/api`
   - `VITE_SOCKET_URL=https://soc-triage-ai.onrender.com`
4. Deploy. Vercel gives you a public URL for the dashboard.

> After deploying the frontend, no extra CORS config is needed — the backend allows
> all origins by default. Tighten this for production if desired.

---

## Optional: Run Wazuh Locally

The app works fully with seeded sample data, so Wazuh is optional. To enable live
ingestion:

```bash
# Clone the Wazuh Docker deployment
git clone https://github.com/wazuh/wazuh-docker.git -b v4.9.0
cd wazuh-docker/single-node

# Generate self-signed certificates
docker compose -f generate-indexer-certs.yml run --rm generator

# Start the Wazuh stack (manager, indexer, dashboard)
docker compose up -d
```

The Wazuh API will be available at `https://localhost:55000` (default credentials
`wazuh` / `wazuh`). Set the `WAZUH_*` variables in `backend/.env`, then use the
**Wazuh** page in the app to check the connection and pull alerts.

---

## License

MIT
