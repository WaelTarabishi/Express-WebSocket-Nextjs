# Express + ws + Next.js Monorepo Demo

Real-time demo with:
- Chat (room: `general`)
- Presence (online usernames)
- Live server clock (`tick` every 1s)
- Reconnect with exponential backoff + jitter + message queue

## Repo structure

- `apps/api` - Node.js + Express + TypeScript + ws
- `apps/web` - Next.js 16 + TypeScript (App Router)
- `packages/shared` - shared event/type contracts

## Run

```bash
pnpm install
pnpm dev
```

Web: http://localhost:3000  
API health: http://localhost:4000/health

Environment variables:
- `NEXT_PUBLIC_WS_URL` (defaults to `ws://localhost:4000/ws`)

See `.env.example`.
