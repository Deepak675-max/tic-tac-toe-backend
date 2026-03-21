# Backend module architecture

NestJS modules, main dependencies, and responsibilities. The app follows a **layered** style: domain rules stay pure; services orchestrate I/O; controllers and gateways are thin.

## Module map

| Module | Responsibility |
|--------|----------------|
| **AppModule** | Global config, TypeORM root, Redis, event emitter, wires feature modules. |
| **AuthModule** | Register/login, JWT issuance, `JwtStrategy` for HTTP + WS guards. |
| **PlayersModule** | Player entity CRUD, leaderboard fields (wins, losses, streak). |
| **MatchesModule** | Match persistence, listing, participant-scoped reads. |
| **GameModule** | Move application, win/draw/timed forfeit, emits `match.updated` for realtime. |
| **MatchmakingModule** | Redis queues (quick match), private rooms, REST + coordination with gateway. |
| **RedisModule** | Shared `ioredis` client from `REDIS_URL` or host/port/TLS env. |
| **RealtimeModule** | `GameGateway` (Socket.IO `/game`): queue, join, move, broadcasts `state`. |

## Dependency direction

- **Domain** (`game/domain`): no Nest imports; unit-tested in isolation.
- **GameService** uses **MatchesService**, **PlayersService**, **EventEmitter2**; does not import the gateway.
- **GameGateway** listens for domain events (e.g. match updates) so HTTP and WebSocket stay decoupled.

## Why Redis and Postgres

- **Postgres**: durable matches, players, authoritative game rows.
- **Redis**: fast FIFO-style matchmaking lists and ephemeral queue state; Lua or atomic list ops avoid race conditions when pairing two players.

## Security notes

- JWT on REST (`Authorization: Bearer`) and Socket.IO (`handshake.auth.token` or same header).
- Moves and match reads are validated against **participant** membership on the server.
