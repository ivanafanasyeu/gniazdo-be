# gniazdo-be

> **Status:** a portfolio project, designed and built as if for production. The docs describe the intended product, architecture, hosting and compliance setup. They are a plan, not a description of a live service, and they may change. Nothing here is legal advice.

Backend of **gniazdo** — a review platform for apartment buildings. People rate what it is like to live in a building (noise isolation, temperature, neighbours, managing company…) to help others before buying or renting. Poland in development, several EU countries at launch.

Stack: NestJS · PostgreSQL + PostGIS · MikroORM.

## Repositories

| Repo                | What       | Docs                                                       |
| ------------------- | ---------- | ---------------------------------------------------------- |
| `gniazdo-be` (this) | NestJS API | shared docs in `docs/`                                     |
| `../gniazdo-fe`     | Astro site | UI material only (`docs/routes.md`, `docs/UI_references/`) |

Backend and frontend are **separate repos**; all shared docs (product, architecture, data model, compliance, decisions) live here.

Why: each app deploys on its own and nothing needs restructuring now. A monorepo would allow importing shared types directly, but types are generated from the OpenAPI spec instead ([architecture](docs/architecture.md#connections)). A separate docs-only repo was too much overhead for now; `docs/` is self-contained so it can move later.

Each repo has a `CONTEXT.md` with notes and domain knowledge for AI agents.

## Docs

| File                                             | Contents                                                |
| ------------------------------------------------ | ------------------------------------------------------- |
| [docs/product.md](docs/product.md)               | What the product is, who it serves, what gets rated     |
| [docs/architecture.md](docs/architecture.md)     | Components, connections, main flows                     |
| [docs/data-model.md](docs/data-model.md)         | Schema with the reasoning behind it                     |
| [docs/compliance.md](docs/compliance.md)         | GDPR, DSA, Omnibus, content rules, go-live checklist    |
| [docs/open-questions.md](docs/open-questions.md) | Questions not decided yet                               |
| [docs/decisions/](docs/decisions/)               | Architecture decision records (cross-cutting decisions) |
| [ROADMAP.md](ROADMAP.md)                         | What to build, in order                                 |
| [SECURITY.md](SECURITY.md)                       | Reporting vulnerabilities, keeping secrets out of git   |
| [CONTEXT.md](CONTEXT.md)                         | Notes for AI agents                                     |

## Setup

Needs Node 24, pnpm (`corepack enable`), Docker and [gitleaks](https://github.com/gitleaks/gitleaks) (`brew install gitleaks`). `pnpm install` turns on a pre-commit hook that checks staged changes for secrets ([SECURITY.md](SECURITY.md)).

```bash
pnpm install
cp .env.example .env   # values match the `db` service in docker-compose.yml
```

Config is validated at startup ([src/config/env.ts](src/config/env.ts)); a missing or invalid variable stops the app with an error naming it.

## Run

Day to day: database in Docker, app on the host.

```bash
pnpm db:up            # PostGIS on localhost:5432 (data kept in a Docker volume)
pnpm mail:up          # Mailpit: every email the app sends, at http://localhost:8025
pnpm db:migrate       # apply pending migrations
pnpm start:dev        # watch mode on PORT (default 3000)
pnpm db:down          # stop containers (add -v to the compose command to wipe data)
```

Production build, as it will run on the app VPS ([decisions/0014](docs/decisions/0014-hosting.md)): `pnpm docker:up` builds the image and runs `db` → `migrate` (one-shot, applies migrations) → `app`.

Probes: `GET /health` (process up, no DB) and `GET /ready` (database reachable).

## Error tracking (Sentry)

Optional: without `SENTRY_DSN` nothing is sent ([decisions/0019](docs/decisions/0019-error-tracking.md)).

1. At [sentry.io](https://sentry.io), sign up with the **EU** data region (it can't be changed later) and create a Node.js / NestJS project.
2. Put its DSN in `.env` as `SENTRY_DSN`.
3. `pnpm sentry:check` sends one test error. It should appear under Issues with a stack trace pointing at `src/observability/sentry-check.ts` and the email in its message replaced by `[email]`.

From then on every 5xx of `pnpm start:dev` is reported, tagged with its `requestId` (the same id as in the logs and the `X-Request-Id` header).

## API contract (OpenAPI)

The frontend generates its client from [`openapi.json`](openapi.json), built from the controllers and their Zod schemas.

```bash
pnpm openapi:export   # rewrite openapi.json; run after changing routes or schemas (an e2e test fails if it's stale)
```

While the app runs outside production: Swagger UI at http://localhost:3000/api/docs, JSON at `/api/docs-json`.

## Database and migrations

MikroORM 7 with PostgreSQL. One config, [src/db/orm.config.ts](src/db/orm.config.ts), is used by the app, the CLI and the migrate script.

```bash
pnpm db:migration:create          # diff entities against the last snapshot → new migration
pnpm db:migration:create:blank    # empty migration for hand-written SQL
pnpm db:migrate                   # apply (CLI, reads .env)
```

Migrations live in `src/db/migrations` and run as a release step (`node dist/db/migrate.js`), never on app boot.

## Test, lint, format

```bash
pnpm test             # unit, no database
pnpm test:e2e         # e2e against a throwaway PostGIS container (Docker must be running)
pnpm test:cov         # coverage
pnpm lint             # oxlint
pnpm fmt              # oxfmt
```

e2e tests never touch the dev database: each run starts a fresh container via Testcontainers, applies migrations, and removes it afterwards.

## License

[MIT](LICENSE)
