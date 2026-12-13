# 0014 — Hosting on EU VPS, Photon on its own server

- **Status:** accepted
- **Date:** 2026-12-13
- **Affects:** [architecture.md](../architecture.md#deployment), [compliance.md](../compliance.md#go-live-checklist), [open-questions.md](../open-questions.md), [SECURITY.md](../../SECURITY.md)

## Context and problem

The app needs somewhere to run before go-live: the API, PostgreSQL + PostGIS, and our own Photon geocoder, which production requires ([0012](0012-geocoder.md)). Data should stay in the EU (GDPR), costs should be low and fixed, and the setup should match what already runs locally (`docker compose`: `db` → `migrate` → `app`).

## Considered options

- **EU VPS, Docker Compose** — cheap, predictable cost, EU data centres, full control; we do backups, OS updates and monitoring ourselves.
- **PaaS (Render, Fly.io, Railway…)** — less to operate; higher cost for a database with PostGIS and for Photon's RAM, mostly US companies, less control over where data sits.
- **Kubernetes (managed or self-run)** — far more than one API and two databases need.

## Decision outcome

**EU VPS, provider OVH or Hetzner** (which one: Q23).

- **App VPS:** reverse proxy with TLS → `app`, plus `db` (PostgreSQL + PostGIS) and the one-shot `migrate`, all via Docker Compose, as in `docker-compose.yml`.
- **Photon VPS:** a separate server running only Photon. It needs much more RAM and disk than the API ([0012](0012-geocoder.md)), is updated on its own schedule (OSM data imports), and a heavy re-index can't slow down the API. It is reachable only from the app VPS (private network or firewall allowlist), never from the internet. `PHOTON_URL` points at its private address.
- **Secrets:** only on the app VPS, in a root-owned env file (mode 600) passed with `docker compose --env-file`; never in the repo, images or CI logs ([SECURITY.md](../../SECURITY.md)).

### Consequences

- Good: data stays in the EU; low fixed cost; production runs the same compose file as the local production build.
- Good: searches still never leave our servers (Photon is ours).
- Bad: we own backups (encrypted, stored off the VPS), OS and image updates, TLS renewal and monitoring.
- Bad: two servers to keep patched; the provider needs a DPA (it processes personal data on our behalf).
