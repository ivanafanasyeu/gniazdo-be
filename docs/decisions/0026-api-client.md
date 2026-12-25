# 0026 — The frontend's API client: openapi-typescript and openapi-fetch

- **Status:** accepted
- **Date:** 2026-12-24
- **Affects:** [architecture.md](../architecture.md#connections), frontend (`pnpm api:sync`)

## Context and problem

gniazdo-fe needs a typed client for the API, generated from `openapi.json` ([architecture.md](../architecture.md#connections)). The generator was left open. The frontend has been built with one since the first screens.

## Considered options

- **openapi-typescript + openapi-fetch**: types only, plus a thin `fetch` wrapper; nothing generated to read or review but one `.d.ts` file.
- A full client generator (Orval, openapi-generator): generated functions per route and optional query hooks; more code in the repo and a heavier tool.

## Decision outcome

**openapi-typescript + openapi-fetch**, as the frontend already does: `pnpm api:sync` there copies `openapi.json` and generates `schema.d.ts`; the same client is used in the browser and on the server.

### Consequences

- Good: a contract change shows as a type error in the frontend at the next `pnpm api:sync`.
- Bad: errors are typed only as far as the spec documents them, so every error status must stay documented (already a rule in CLAUDE.md).
