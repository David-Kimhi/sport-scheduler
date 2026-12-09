# Sport Scheduler

Find your teams' and leagues' upcoming games and add them to your calendar.
Live at https://sport-scheduler.com.

| Folder | What |
|---|---|
| `apps/api` | Express + TypeScript API, and the nightly scraper (api-sports → MongoDB) |
| `apps/web` | React + Vite website, served by Caddy |
| `docs/v2-plan` | Roadmap and designs (`04-roadmap…`, `05-live-updates-design.md`) |
| `docker-compose.yml` | Production stack on the VPS |
| `scripts/` | `deploy.sh`, `smoke-prod.sh` |

## Develop

```bash
cd apps/api && docker compose -f docker-compose.dev.yml up -d   # local Mongo + API on :3000
./scripts/seed-local.sh                                          # (in apps/api) copy a slice of prod data, read-only
cd ../web && npx vite                                            # website on :5173
```

## Deploy

Push to `main`. GitHub Actions builds the image of each app whose folder changed
(`ghcr.io/david-kimhi/sport-scheduler-api` / `-web`). Then, with the local dev stack up:

```bash
./scripts/deploy.sh          # or: api | web
```

It waits for CI, tests the exact CI image under production memory limits, deploys
with an automatic rollback if the health check fails, and smoke-tests the live site.
The server never builds anything.
