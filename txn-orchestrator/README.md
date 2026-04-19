# txn-orchestrator

FastAPI service that turns natural-language descriptions of real estate transactions into structured, validated draft records using Anthropic's Claude. Drafts are persisted to Postgres and can be iteratively refined in the same session.

## What it does

Given a prompt like:

> "$20,000 commission for 123 Main St. Split 60/40 between Alice and Bob, with a 10% referral to Carol."

the service:

1. Sends the prompt to Claude with a strict JSON schema.
2. Validates the result (agent splits must sum to 100, commission > 0, address required).
3. Persists a `draft` transaction keyed by a client-supplied `session_id`.
4. Returns the structured draft so the caller can iterate.

Follow-up prompts (`"change the gross commission to $25,000"`, `"add a 5% referral to Dave"`) patch the most recent draft in that session.

## Endpoints

Base: `http://localhost:8000`

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/` | Health check |
| `POST` | `/parse/` | Debug: parse a prompt → JSON (no persistence) |
| `POST` | `/parse/update` | Apply a prompt as an edit to the latest draft in a session |
| `POST` | `/transactions/from-prompt` | Create a new draft from a prompt |
| `POST` | `/transactions/` | Create a draft from explicit JSON |
| `GET` | `/transactions/{txn_id}` | Fetch a draft by id |

Request/response shapes live in [app/models/schemas.py](app/models/schemas.py).

## Running

### With the top-level compose (recommended)

From the `txn-studio/` directory:

```bash
docker compose up --build
```

This brings up Postgres + this API + the UI together.

### Standalone (this service only)

```bash
docker compose up --build    # from inside txn-orchestrator/
```

### Locally (no Docker)

Requires Python 3.12 and a running Postgres.

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # then fill in ANTHROPIC_API_KEY
uvicorn app.main:app --reload
```

## Configuration

All settings are read from environment variables (or `.env`). See [app/core/config.py](app/core/config.py) for the full list.

| Var | Default | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | — | Required |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-6` | |
| `DATABASE_URL` | `postgresql+asyncpg://app:app@localhost:5432/txn` | Async driver |
| `LLM_MAX_TOKENS` | `300` | |
| `LLM_TEMPERATURE` | `0` | Deterministic parsing |
| `ENABLE_VALIDATION` | `true` | Turn off to accept anything the LLM returns |
| `LOG_LEVEL` | `INFO` | |

## Project layout

```
app/
├── main.py                     # FastAPI app, router wiring, lifespan
├── core/config.py              # pydantic-settings
├── models/
│   ├── db.py                   # SQLAlchemy async session + Transaction table
│   └── schemas.py              # Pydantic request/response models
├── routes/
│   ├── parse.py                # /parse/*
│   └── transactions.py         # /transactions/*
└── services/
    ├── llm_service.py          # Claude call + JSON extraction
    ├── transaction_service.py  # Persistence + session lookup
    └── validation_service.py   # Business-rule checks
```

## Notes

- **No CORS middleware.** The UI calls this service through a server-side Next.js Route Handler, so cross-origin requests never happen. If you want to call from a browser directly, add `CORSMiddleware` in [app/main.py](app/main.py).
- **No auth.** This is a dev/demo service.
- **Session state.** `session_id` is any client-supplied UUID; the server just looks up the latest draft with that id for updates.
