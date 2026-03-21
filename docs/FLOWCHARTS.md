# Flowcharts (Mermaid)

Render these in GitHub, VS Code (Mermaid preview), or any Mermaid-capable viewer.

## Quick match (queue)

```mermaid
flowchart LR
  A[Client A: joinQueue] --> Q[(Redis queue)]
  B[Client B: joinQueue] --> Q
  Q --> P{Pair available?}
  P -->|yes| M[Create match in Postgres]
  M --> E[Emit queueMatched to both]
  P -->|no| W[Status: waiting]
```

## Authoritative move

```mermaid
sequenceDiagram
  participant C as Client
  participant G as GameGateway
  participant S as GameService
  participant DB as Postgres

  C->>G: move { matchId, row, col }
  G->>S: apply move (participant check)
  S->>DB: persist state
  S-->>G: updated state / event
  G-->>C: ack + broadcast state to match room
```

## Login and queue hygiene

```mermaid
flowchart TD
  L[Login or register] --> T[Store JWT client-side]
  T --> LA[POST queue/leave-all]
  LA --> R[Clear stale Redis queue entries]
  R --> OK[Safe to joinQueue again]
```
