# txn-studio

An LLM-powered workbench for drafting real estate transactions from plain English. Describe a deal in natural language, and txn-studio turns it into a structured, validated record — then lets you keep chatting to refine it.

```
"$20,000 commission for 123 Main St. Split 60/40 between Alice and Bob,
 with a 10% referral to Carol."
                              │
                              ▼
          ┌──────────────────────────────────────┐
          │  address:        123 Main St         │
          │  gross_commission: $20,000           │
          │  agents:   Alice 60% · Bob 40%       │
          │  referrals: Carol 10%                │
          │  status:   draft                     │
          └──────────────────────────────────────┘
```

## What's in the box

txn-studio is a small monorepo with three moving parts, wired together by a single `docker-compose.yml`:

| Service | Path | Stack | Purpose |
|---|---|---|---|
| `ui` | [txn-orchestrator-ui/](txn-orchestrator-ui/) | Next.js 16 · React 19 · TypeScript | Chat-style front-end with a live draft sidebar |
| `api` | [txn-orchestrator/](txn-orchestrator/) | FastAPI · SQLAlchemy (async) · Pydantic | LLM parsing, validation, and persistence |
| `db` | — | Postgres 16 | Stores draft transactions keyed by `session_id` |

The UI talks to the API through a server-side Next.js Route Handler — the browser never hits the backend directly, so there's no CORS to configure.

## Architecture

```
┌────────────┐     HTTP      ┌────────────────────┐      HTTP      ┌──────────────┐
│  Browser   │ ───────────▶ │  Next.js server     │ ─────────────▶│  FastAPI     │
│ (chat UI)  │ ◀─────────── │  /api/[...path]     │ ◀──────────── │  txn-orch.   │
└────────────┘              │  route proxy        │               └──────┬───────┘
                            └─────────────────────┘                      │
                                                                         │ async SQLAlchemy
                                                                         ▼
                                                                 ┌──────────────┐
                                                                 │  Postgres 16 │
                                                                 └──────────────┘
                                                                         ▲
                                                                         │ Anthropic API
                                                                         │ (Claude)
```

Request lifecycle for a new transaction:

1. User types a prompt in the UI.
2. Browser → `POST /api/transactions/from-prompt` on the Next server, carrying a client-generated `session_id` (UUID).
3. The Route Handler forwards it to the FastAPI service.
4. FastAPI calls Claude with a strict JSON schema, validates the result (splits sum to 100, commission > 0, address required), and persists a `draft` row.
5. The structured draft flows back through the proxy to the UI.
6. Follow-up prompts in the same session → `POST /api/parse/update` patches the latest draft.

## Quick start

### Prerequisites

- Docker + Docker Compose
- An Anthropic API key

### 1. Configure the API key

The backend reads its configuration from [txn-orchestrator/.env](txn-orchestrator/.env). Create it from the template (or edit the existing file) and fill in your key:

```bash
# txn-orchestrator/.env
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-4-6
```

> ⚠️ Do not commit real API keys. Rotate any key that has been checked in.

### 2. Bring everything up

From this directory:

```bash
docker compose up --build
```

| Service | URL |
|---|---|
| UI | http://localhost:3000 |
| API | http://localhost:8000 |
| API docs (Swagger) | http://localhost:8000/docs |
| Postgres | `localhost:5433` (user `app`, password `app`, db `txn`) |

### 3. Try it

Open http://localhost:3000 and enter something like:

> *"$18,500 gross commission for 742 Evergreen Terrace, closing May 3. Split 70/30 between Marge and Lisa."*

Then refine it:

> *"Actually bump the commission to $22,000 and add a 5% referral to Homer."*

## Running services individually

### Backend only

```bash
cd txn-orchestrator
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Requires Python 3.12 and a reachable Postgres. See [txn-orchestrator/README.md](txn-orchestrator/README.md) for the full configuration matrix.

### Frontend only

```bash
cd txn-orchestrator-ui
npm install
TXN_API_URL=http://localhost:8000 npm run dev
```

Requires Node 20+. See [txn-orchestrator-ui/README.md](txn-orchestrator-ui/README.md) for proxy/build details.

## Configuration reference

All configuration is environment-driven. The compose file sets the values below; override them in `.env` or shell before `docker compose up`.

### Backend (`api`)

| Var | Default | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | — | **Required** |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-6` | Any Anthropic model id |
| `DATABASE_URL` | `postgresql+asyncpg://app:app@db:5432/txn` | Async driver required |
| `LLM_MAX_TOKENS` | `300` | |
| `LLM_TEMPERATURE` | `0` | Deterministic parsing |
| `ENABLE_VALIDATION` | `true` | Skip business rules if `false` |
| `LOG_LEVEL` | `INFO` | |

### Frontend (`ui`)

| Var | Default | Notes |
|---|---|---|
| `TXN_API_URL` | `http://api:8000` (in compose) | Read at request time by the Route Handler |
| `NODE_ENV` | `production` | |

### Database (`db`)

| Var | Default |
|---|---|
| `POSTGRES_USER` | `app` |
| `POSTGRES_PASSWORD` | `app` |
| `POSTGRES_DB` | `txn` |

Data is persisted in the `pgdata` Docker volume.

## API surface

Full documentation at http://localhost:8000/docs.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/` | Health check |
| `POST` | `/parse/` | Debug: parse prompt → JSON, no persistence |
| `POST` | `/parse/update` | Apply a prompt as an edit to the latest draft in a session |
| `POST` | `/transactions/from-prompt` | Create a draft from a prompt |
| `POST` | `/transactions/` | Create a draft from explicit JSON |
| `GET` | `/transactions/{txn_id}` | Fetch a draft by id |

## Repository layout

```
txn-studio/
├── docker-compose.yml          # Orchestrates db + api + ui
├── txn-orchestrator/           # FastAPI backend
│   ├── app/
│   │   ├── main.py             # App factory, router wiring
│   │   ├── core/config.py      # pydantic-settings
│   │   ├── models/             # SQLAlchemy + Pydantic schemas
│   │   ├── routes/             # /parse and /transactions
│   │   └── services/           # LLM, persistence, validation
│   ├── Dockerfile
│   └── requirements.txt
└── txn-orchestrator-ui/        # Next.js frontend
    ├── app/
    │   ├── page.tsx            # Chat page
    │   ├── api/[[...path]]/    # Runtime proxy to TXN_API_URL
    │   └── components/         # Sidebar, TxnCard
    ├── lib/                    # Shared types + formatters
    └── Dockerfile
```

## Common tasks

**Reset the database**

```bash
docker compose down -v      # removes the pgdata volume
docker compose up --build
```

**Tail logs for a single service**

```bash
docker compose logs -f api
docker compose logs -f ui
```

**Rebuild after dependency changes**

```bash
docker compose build --no-cache api   # or ui
docker compose up
```

**Run backend tests / shell into the API container**

```bash
docker compose exec api bash
```

## Design notes

- **No auth, no CORS.** This is a dev/demo project. The UI proxy pattern means the browser only ever hits the Next server, so CORS is moot — but there's also no user model, no session auth, and no rate limiting.
- **Sessions are client-owned.** A `session_id` is just a UUID the UI generates; the server looks up "the latest draft with this id" when applying an update. Clearing the chat rotates the UUID.
- **Deterministic LLM.** `LLM_TEMPERATURE=0` keeps parsing stable across retries. Validation runs *after* the LLM response, so the model can't silently produce invalid splits.
- **Standalone Next build.** The UI Dockerfile produces a minimal `.next/standalone` image. Because `next.config.js` rewrites bake destinations at build time in standalone mode, the API URL is read at request time by a Route Handler instead.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| UI loads but all requests 502 | `TXN_API_URL` not reachable from the UI container — check `docker compose logs ui` |
| API boots then crashes on first request | Missing or invalid `ANTHROPIC_API_KEY` |
| `port 5433 already allocated` | Another Postgres is using the host port; change the left side of `5433:5432` in `docker-compose.yml` |
| Drafts don't persist between restarts | You ran `docker compose down -v`, which wipes the `pgdata` volume |

## License

Not specified — treat as private/unlicensed until the owner adds one.
