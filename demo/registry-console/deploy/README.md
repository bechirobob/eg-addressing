# Registry console demonstration: operations

A standalone demonstration of the officers' registry console, running on simulated data. It shares
no database, network, image build or secret with the pilot stack (`eg-addressing-*`) or the census
projects on the same host. Nothing in it is a real address, person or decision, and it never
connects to a registry authority.

Public URL: https://eg-addressing.51.195.20.137.sslip.io/dashboard, on the pilot's own address (read
only: Caddy passes GET and HEAD, refuses everything else with 405, sends
`X-Robots-Tag: noindex, nofollow`, and strips every cookie but the console's own `registry_locale`).
The console is built with `NEXT_PUBLIC_BASE_PATH=/dashboard`. The old name,
https://registry-demo.51.195.20.137.sslip.io, redirects there.

## Layout on the host

`~/projects/eg-addressing-demo/` on BenjiSSH:

| Path | What it is |
| --- | --- |
| `compose.yaml` | Compose project `eg-addressing-demo`: `db`, `sim`, `console` |
| `compose.operator.yaml` | Maintenance overlay: publishes the database on `127.0.0.1:5441`. Do not leave it on. |
| `.db.env`, `.roles.env`, `.app.env`, `.sim.env` | Credentials, mode 600, generated on the host, never copied off it |
| `db/` | `001_schema.sql`, `002_osm_load.sql`, `003_roles.sql` |
| `load/` | OpenStreetMap CSV extract and the reference package SQL |
| `app-src/` | Synced source tree, with Linux `node_modules` installed in the runtime image |
| `app/.next/standalone` | Console build, mounted read only into `console` |
| `sim-runtime/` | Simulator runtime (TypeScript, the location code engine, the `pg` driver), mounted read only into `sim` |
| `/etc/caddy/eg-addressing-dashboard-route.caddy` | The `/dashboard` route, imported inside the pilot's site block in `/etc/caddy/Caddyfile` |
| `/etc/caddy/eg-addressing-demo.caddy` | Redirect from the old `registry-demo` name, imported at the end of `/etc/caddy/Caddyfile` |

Services:

- `db`: `postgis/postgis:16-3.4` on the internal `data` network, no published port.
- `sim`: the only writer, role `registry_sim`. Advances the pilot every 3 seconds in one
  transaction and records a heartbeat. Healthy while a tick has committed in the last 30 seconds.
- `console`: role `console_reader` (SELECT only, read-only transactions, 8 s statement timeout),
  published on `127.0.0.1:3142` for Caddy.

Both Node services run on `eg-addressing-demo-runtime:node-26.15.0`, a Node image tagged for this
project so census rebuilds never change it; read-only root, all
capabilities dropped, memory capped (384 MB sim, 640 MB console, 768 MB database).

## Routine tasks

Deploy a console change (from `demo/registry-console`):

```sh
rsync -a --delete --exclude node_modules --exclude .next --exclude '.env*' --exclude deploy --exclude .impeccable ./ BenjiSSH:projects/eg-addressing-demo/app-src/
ssh BenjiSSH 'cd ~/projects/eg-addressing-demo && ./build-console.sh && docker compose -f compose.yaml restart console'
```

The build swaps `app/` whole, so the console must be restarted to see it.

Deploy a simulator change: sync the source the same way, then

```sh
ssh BenjiSSH 'cd ~/projects/eg-addressing-demo && ./assemble-sim.sh && docker compose -f compose.yaml restart sim'
```

On start the simulator catches up from its last tick to now, then runs live.

Run SQL as the owner: `./psql.sh -c '...'` on the host (uses the password inside the container).

Check health:

```sh
docker ps --format '{{.Names}} {{.Status}}' | grep eg-addressing-demo
curl -s https://eg-addressing.51.195.20.137.sslip.io/dashboard/api/live | head -c 200
```

`heartbeat` in `/api/live` should be a few seconds old.

## Rebuilding from nothing

1. `docker compose -f compose.yaml up -d db`, then load `db/001_schema.sql`, `load/reference.sql`,
   `db/002_osm_load.sql` and `db/003_roles.sql` with `psql.sh` (`PSQL_WORKDIR=/load` for the CSV loads),
   setting the role passwords from `.roles.env`.
2. Seed the history: run `node sim/run.ts seed` once in the runtime image with `.sim.env`
   (about 80 seconds; roughly 0.9 million rows from 15 July 2026 to now).
3. `./assemble-sim.sh && ./build-console.sh`, then `docker compose -f compose.yaml up -d`.

The seed refuses to run against a database that already has records.

## Removing it

`docker compose -f compose.yaml down -v` removes the containers and the database volume. Then remove
both import lines, `/etc/caddy/eg-addressing-dashboard-route.caddy` and
`/etc/caddy/eg-addressing-demo.caddy`, validate and reload Caddy, and delete
`~/projects/eg-addressing-demo`.
