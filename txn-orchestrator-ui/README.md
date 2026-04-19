# txn-orchestrator-ui

Chat-style Next.js front-end for the [txn-orchestrator](../txn-orchestrator) service. Describe a real estate transaction in plain English and watch a structured draft build up; keep chatting to refine it.

- Next 16 (App Router) + React 19 + TypeScript
- Dark chatbot UI, live draft sidebar, backend health indicator
- Server-side catch-all Route Handler proxies `/api/*` to the backend

## Running

### With the top-level compose (recommended)

From the `txn-studio/` directory:

```bash
docker compose up --build
```

UI: http://localhost:3000

### Standalone (dev)

Needs Node 20+.

```bash
npm install
TXN_API_URL=http://localhost:8000 npm run dev
```

The API must be reachable at `TXN_API_URL`; the in-app proxy reads it per request.

## How the proxy works

The browser only ever talks to the Next.js server on port 3000. Requests to `/api/*` land in a catch-all Route Handler at [app/api/[[...path]]/route.ts](app/api/[[...path]]/route.ts) which forwards the method, headers, and body to `${TXN_API_URL}/<path>` at request time.

Why a Route Handler and not `next.config.js` rewrites: in `output: "standalone"` mode, `next.config.js` isn't shipped with the build, so a rewrite's destination gets baked in at build time. A Route Handler reads `TXN_API_URL` at runtime and stays correct across environments.

## Chat flow

1. User types a prompt.
2. First message in a session → `POST /api/transactions/from-prompt` with a client-generated `session_id` (UUID).
3. Follow-up messages → `POST /api/parse/update` with the same `session_id`.
4. The server returns the latest draft; the UI renders it inline and in the sidebar.
5. "New conversation" clears the session and starts over.

## Project layout

```
app/
├── layout.tsx
├── page.tsx                      # Chat page (client component)
├── globals.css
├── api/[[...path]]/route.ts      # Runtime proxy to TXN_API_URL
└── components/
    ├── Sidebar.tsx               # Brand, new-chat, live draft, tips
    └── TxnCard.tsx               # Transaction card rendered in chat
lib/
├── types.ts                      # Mirrors backend Pydantic models
└── format.ts                     # UUID + currency helpers
```

## Configuration

| Var | Default | Notes |
|---|---|---|
| `TXN_API_URL` | `http://localhost:8000` | Backend base URL. Read at request time by the proxy handler. |

## Build

```bash
npm run build        # produces .next/standalone
npm run start        # runs the standalone server
```

The included [Dockerfile](Dockerfile) is a multi-stage build that outputs a minimal image based on `.next/standalone`.
