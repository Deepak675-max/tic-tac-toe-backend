# LILA Tic-Tac-Toe — NestJS backend

Server-authoritative multiplayer Tic-Tac-Toe aligned with the **LILA Backend Assignment** (multiplayer rooms, matchmaking, real-time state, optional leaderboard and timed mode). The assignment references **Nakama**; this repo implements the same responsibilities with **NestJS**, **PostgreSQL**, and **Redis** for a clear deployment and code story.

---

## Contents

1. [Setup and installation](#1-setup-and-installation)  
2. [Architecture and design decisions](#2-architecture-and-design-decisions)  
3. [Deployment process](#3-deployment-process)  
4. [API and server configuration](#4-api-and-server-configuration)  
5. [Testing multiplayer functionality](#5-testing-multiplayer-functionality)  
6. [Features](#features)  
7. [Scripts](#scripts)  
8. [License](#license)

---

## 1. Setup and installation

### Prerequisites

- **Node.js 20+**
- **PostgreSQL** and **Redis** — local via Docker, or managed (Neon, Supabase, Redis Cloud, etc.)

### Steps

1. **Clone and install**

   ```bash
   git clone <repository-url>
   cd nakama-server
   npm install
   ```

2. **Environment**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` for your databases and secrets (see [§4 Environment variables](#environment-variables)).

3. **Start databases (optional local stack)**

   ```bash
   docker compose up -d
   ```

   This starts Postgres (`lila` / `lila` / `tictactoe`) and Redis on default ports — match `DATABASE_*` and `REDIS_*` in `.env`, or use cloud URLs instead.

4. **Run the API**

   ```bash
   npm run start:dev
   ```

   The server listens on **`PORT`** from `.env` (default **3000**). Log line: `Listening on <port>`.

   - **REST base:** `http://localhost:<PORT>/api/v1`
   - **Socket.IO:** same origin, **namespace** `/game` (Engine.IO path `/socket.io/` — do not use a raw `ws://.../game` URL; see [§4 WebSocket notes](#websocket-socketio)).

5. **Optional React client**

   ```bash
   cd frontend && npm install && npm run dev
   ```

   Vite defaults to **5173**. If the API is not on `localhost:3000`, set `VITE_API_URL` / `VITE_WS_URL` per `frontend/.env.example` and `frontend/README.md`.

6. **Production build (local smoke test)**

   ```bash
   npm run build
   npm run start:prod
   ```

### Docker (API image)

- **Build:** `docker build -t nakama-server .` (note the trailing `.` for build context).
- **Run:** supply `--env-file .env`, publish `-p <PORT>:<PORT>`, and ensure `DATABASE_*` / `REDIS_*` or `REDIS_URL` reach your databases.
- **Compose (Postgres + Redis + API):** `docker compose --profile app up -d` — the `api` service sets `DATABASE_HOST=postgres` and `REDIS_HOST=redis` on the compose network. If you use **only** Redis Cloud, adjust `depends_on` / env so the API does not require the bundled Redis container.

---

## 2. Architecture and design decisions

### Layered structure

| Layer | Responsibility |
|--------|----------------|
| **Domain** (`game/domain`) | Pure rules: board, moves, win/draw — **no I/O**. |
| **Application** (`game`, `matchmaking`, `players`) | Orchestration, persistence, Redis queue pairing. |
| **Infrastructure** | TypeORM + PostgreSQL, `ioredis`, JWT, Socket.IO. |
| **Interfaces** | REST controllers, WebSocket namespace `/game`. |

### Design choices (summary)

- **Server authority:** Every move is validated and applied on the server; clients only send intent (`row`, `col`). Match state is read from the API or pushed via Socket.IO **`state`** events.
- **Why not Nakama here:** The assignment allows equivalent behavior with a stack you control; Nest gives explicit modules, TypeORM entities, and a single deployable Node service.
- **Postgres vs Redis:** Postgres holds durable **matches** and **players**; Redis holds **matchmaking queues** and related ephemeral keys for low-latency pairing.
- **Decoupling realtime from domain:** `GameService` emits events (e.g. `match.updated`); the gateway subscribes so HTTP and WebSockets do not entangle business logic.
- **JWT:** Same token secures REST and the Socket.IO handshake (`handshake.auth.token` or `Authorization: Bearer`).

### Further documentation

| Document | Contents |
|----------|----------|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Modules, dependencies, security notes |
| [docs/HIGH_LEVEL_ARCHITECTURE.md](docs/HIGH_LEVEL_ARCHITECTURE.md) | Client ↔ API ↔ Postgres/Redis |
| [docs/FLOWCHARTS.md](docs/FLOWCHARTS.md) | Mermaid diagrams (queue, moves, queue hygiene) |

---

## 3. Deployment process

### Checklist

1. **Provision** PostgreSQL and Redis (managed services or your own containers).
2. **Configure production environment** (see [Environment variables](#environment-variables)):
   - Strong, unique **`JWT_SECRET`**
   - **`TYPEORM_SYNC=false`** and run schema migrations (TypeORM migrations are not committed in this repo — add before locking production schema)
   - **`DATABASE_SSL=true`** (or `PGSSLMODE=require`) if the provider requires TLS
   - **`REDIS_URL`** or host/port/password + **`REDIS_TLS`** as required
3. **Build and run**

   ```bash
   npm ci
   npm run build
   npm run start:prod
   ```

   Or run the **Docker** image behind your orchestrator with the same env vars.

4. **Reverse proxy** (nginx, Caddy, cloud load balancer): terminate TLS at the edge; **enable WebSocket upgrades** for Socket.IO (long-polling + upgrade on `/socket.io/`).
5. **Multiple API instances:** For horizontal scaling of Socket.IO, add a [Redis adapter](https://socket.io/docs/v4/redis-adapter/) so rooms span processes. A **single** Node process is sufficient for demos and small deployments.

### Health check

- **`GET /api/v1/health`** — process liveness and Redis `PING`. Use for load balancers; extend with DB checks if your platform requires it.

---

## 4. API and server configuration

### HTTP server behavior

| Aspect | Value |
|--------|--------|
| **Global prefix** | `/api/v1` |
| **Port** | `process.env.PORT` (default `3000`) |
| **CORS** | `origin: '*'`, methods include `GET`, `POST`, `OPTIONS`, etc.; `credentials: true` |
| **Security** | `helmet()` |
| **Body limit** | JSON / urlencoded **5mb** |
| **Validation** | Global `ValidationPipe` (whitelist, transform) |
| **Responses** | Wrapped JSON `{ success, data, timestamp }` via `ResponseInterceptor` unless changed |

### Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | HTTP port (default `3000`) |
| `NODE_ENV` | No | Typical: `development` / `production` |
| `DATABASE_HOST` | No* | Postgres host (default `localhost`) |
| `DATABASE_PORT` | No | Default `5432` |
| `DATABASE_USER` | No | Default `lila` |
| `DATABASE_PASSWORD` | No | Default `lila` |
| `DATABASE_NAME` | No | Default `tictactoe` |
| `DATABASE_SSL` | No | `true` / `1` — enable TLS to Postgres (common for cloud) |
| `PGSSLMODE` | No | Set `require` to force SSL (alternative to `DATABASE_SSL`) |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | No | `true` — verify server certificate (stricter) |
| `REDIS_URL` | No | If set, single URL (e.g. `rediss://...` for Redis Cloud); overrides host/port/password |
| `REDIS_HOST` | No | Default `localhost` |
| `REDIS_PORT` | No | Default `6379` |
| `REDIS_PASSWORD` | No | Auth when not using URL |
| `REDIS_USERNAME` | No | Some providers (e.g. `default`) |
| `REDIS_TLS` | No | `true` / `1` when TLS required without `rediss://` |
| `JWT_SECRET` | **Yes in prod** | Signing key for access tokens |
| `JWT_EXPIRES_SECONDS` | No | Default `604800` (7 days) |
| `TYPEORM_SYNC` | No | Schema sync; set **`false`** in production |

\*Required in the sense that Postgres must be reachable with correct credentials.

### REST API overview

All routes under **`/api/v1`**. Bearer **`Authorization: Bearer <JWT>`** where marked.

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/register` | — | `{ "username" }` → token + player |
| POST | `/auth/login` | — | Existing username |
| GET | `/matchmaking/rooms` | — | Open waiting rooms |
| GET | `/matchmaking/queue/active?mode=classic` or `timed&turnSeconds=30` | Bearer | Polling: `waiting` / `matched` + state |
| POST | `/matchmaking/queue/leave-all` | Bearer | Leave all quick-match queues |
| POST | `/matchmaking/queue/join` | Bearer | `{ mode, turnSeconds? }` |
| POST | `/matchmaking/rooms` | Bearer | Create private room |
| POST | `/matchmaking/rooms/join` | Bearer | `{ roomCode }` |
| GET | `/matches` | Bearer | Recent matches (`limit`) |
| GET | `/matches/:id` | Bearer | Full state (participant only) |
| GET | `/leaderboard?limit=50` | — | Rankings |
| GET | `/health` | — | Liveness + Redis; `data.redisVia` is `url` or `host` |

### WebSocket (Socket.IO)

Connect with a **Socket.IO client** to server URL **`http(s)://<host>:<PORT>`** and **namespace `/game`**.

Authenticate with **`handshake.auth.token = "<JWT>"`** or **`Authorization: Bearer <JWT>`** on the handshake.

**Client → server**

| Event | Payload | Notes |
|-------|---------|--------|
| `joinQueue` | `{ mode, turnSeconds? }` | Quick match |
| `leaveQueue` | `{ mode, turnSeconds? }` | Leave queue; also on disconnect while waiting |
| `joinMatch` | `{ matchId }` | Join match room |
| `move` | `{ matchId, row, col }` | Server validates turn / rules |
| `leaveMatch` | `{ matchId }` | |

**Server → client**

| Event | When |
|-------|------|
| `queueMatched` | `{ matchId, state }` to both players when paired |
| `state` | Broadcast to `match:<matchId>` on authoritative updates |

**Acknowledgements:** Handler return values are Socket.IO **acks** only if the client **`emit(..., callback)`** passes a callback.

**Do not** open a raw WebSocket to `ws://host/game` — use Socket.IO (Engine.IO at `/socket.io/`, namespace `/game`). In Postman, use a **Socket.IO** request type when available.

---

## 5. Testing multiplayer functionality

### A. Two browsers (recommended)

1. Start API (`npm run start:dev`) and optional **`frontend`** (`npm run dev`).
2. **Browser A (normal):** register/login, start **Find match** or create a **private room**.
3. **Browser B (incognito or another profile):** register/login as a **different** user, then **Find match** or **join room code**.
4. Confirm both land in the same match; take turns; verify **win / draw** and leaderboard if applicable.

### B. REST + two JWTs (no UI)

1. `POST /api/v1/auth/register` twice (different usernames) — save both **`accessToken`** values.
2. **Quick match:** with Bearer token A, `POST /api/v1/matchmaking/queue/join` `{ "mode": "classic" }` → expect `waiting`. With token B, same request → expect **`matched`** and a shared **`matchId`** (or inspect `state`).
3. **Private room:** token A `POST /api/v1/matchmaking/rooms` → `roomCode`. Token B `POST /api/v1/matchmaking/rooms/join` with that code.
4. Use any **Socket.IO client** library: connect with each JWT, emit **`joinMatch`** with the same `matchId`, then **`move`** on alternating turns (`row`/`col` 0–2).

### C. Automated tests

```bash
npm run test        # Unit tests (includes domain / engine logic)
npm run test:e2e    # Requires Postgres + Redis (e.g. docker compose up -d)
```

---

## Features

- **Server-authoritative moves** — validation only on the server.
- **Matchmaking** — Redis-backed pairing queue.
- **Private rooms** — host code; guest joins by code.
- **Room discovery** — `GET /matchmaking/rooms`.
- **Real-time** — Socket.IO `/game` + `GET /matches/:id`.
- **Leaderboard** — persisted on `players`.
- **Timed mode** — per-move deadline; auto-forfeit when expired.

### Redis / queue hygiene (quick match)

Player ids remain in Redis until paired or removed (disconnect while waiting, **leave queue**, or **`POST .../queue/leave-all`**). After login/register the client should call **`leave-all`** once (see frontend) to clear stale cloud entries — not on every cold page load, or you can race with **join queue**.

---

## Scripts

```bash
npm run start:dev    # Dev with watch
npm run build        # Compile to dist/
npm run start:prod   # node dist/main.js
npm run test         # Unit tests
npm run test:e2e     # E2E (Postgres + Redis required)
```

---

## License

UNLICENSED (private / assignment use).
#   t i c - t a c - t o e - b a c k e n d  
 