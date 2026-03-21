# High-level architecture

End-to-end view: clients, this API, and data stores.

## Components

```text
┌─────────────┐     REST /api/v1      ┌──────────────────┐
│  Web client │ ◄────────────────────► │   NestJS API     │
│  (optional  │     JWT (Bearer)      │   + Socket.IO    │
│  frontend)  │ ◄──── /game NS ────► │   namespace /game│
└─────────────┘                       └────────┬─────────┘
                                               │
                    ┌──────────────────────────┼──────────────────────────┐
                    ▼                          ▼                          ▼
             ┌────────────┐            ┌────────────┐              ┌────────────┐
             │ PostgreSQL │            │   Redis    │              │  (JWT      │
             │ matches,   │            │ queues,    │              │   stateless)│
             │ players    │            │ room flow  │              └────────────┘
             └────────────┘            └────────────┘
```

## Typical multiplayer flow (quick match)

1. Client **registers or logs in** → receives JWT.
2. Client opens Socket.IO to **`/game`** with the same JWT.
3. Client emits **`joinQueue`** (or uses **`POST .../queue/join`** for REST-only tests).
4. Server pairs two waiting players in Redis, creates a **match** in Postgres, notifies both via **`queueMatched`** (and/or REST polling on `queue/active`).
5. Both **`joinMatch`**, then alternate **`move`** until win/draw/forfeit; server broadcasts **`state`** to the match room.

## Private rooms

1. Host **`POST /matchmaking/rooms`** → `roomCode` + `matchId`.
2. Guest **`POST /matchmaking/rooms/join`** with code.
3. Same Socket.IO **`joinMatch`** / **`move`** path as above.
