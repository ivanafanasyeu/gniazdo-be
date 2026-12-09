# 0007 — One domain layer, separate APIs per consumer

- **Status:** accepted
- **Date:** 2026-11-26
- **Affects:** [architecture.md](../architecture.md), backend code structure, [ROADMAP.md](../../ROADMAP.md)

## Context and problem

Three kinds of consumers:

- **Our FE** — changes weekly, cookie session, knows the user.
- **B2B partners** (listing sites, developers) — integrate once and expect the contract to hold for years; API keys; need quotas, caching, monitoring per key.
- **AI agents via MCP** — post-MVP.

One shared API would force a choice between freezing the UI and breaking partners (Hyrum's law: with enough users, every observable behaviour gets depended on). Mixing cookie and API-key auth on one endpoint makes authorization easy to get wrong, and shared DTOs risk leaking user data when entities grow (OWASP API3).

## Considered options

1. **One REST API for everyone** — least code; couples UI changes to partner stability.
2. **One domain layer, separate entry points per consumer** (ports and adapters / hexagonal, BFF for the FE, "open host service" for partners) — two DTO sets, more mapping.
3. **GraphQL** — flexible for the FE; too heavy here, awkward for public caching and B2B.
4. **tRPC** — poor fit with NestJS and a separate FE repo; unusable for B2B.

## Decision outcome

Option 2, as a modular monolith, applied pragmatically:

- **Domain / application layer** — NestJS modules and services hold all business logic (dedup, review edits + revisions, scoring, visibility rules).
- **Entry points (thin):**
  - `/api` — internal BFF: UI-shaped endpoints allowed (e.g. building + score summary + first page of reviews), changes freely, session cookie.
  - `/public/v1` — strict REST, versioned, OpenAPI-documented, cursor pagination, consistent errors, API key, own DTOs that never expose user data. New major version only for breaking changes.
  - MCP server — on the same services as the public API (Q5).
- **Infrastructure** — MikroORM/Postgres, `GeocodingProvider`, ID verification provider. Interfaces only where swapping is expected (e.g. geocoder) — no interface for every repository.
- **MVP:** domain services + `/api` only. `/public/v1` and MCP come with the first partner.

### Consequences

- Good: UI evolves without breaking partners; separate auth, limits and DTOs per entry point; logic in one place; adding MCP is a thin adapter; domain testable without HTTP; public API can later become its own deployable along the existing boundary.
- Bad: two DTO sets and controller groups — mapping boilerplate.
- Folder layout decided when coding starts.
