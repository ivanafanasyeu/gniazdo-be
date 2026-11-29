# gniazdo-be

Backend of **gniazdo** — a review platform for apartment buildings. People rate what it is like to live in a building (noise isolation, temperature, neighbours, managing company…) to help others before buying or renting. Poland first, EU shortly after.

Stack: NestJS · PostgreSQL + PostGIS · MikroORM.

## Repositories

| Repo | What | Docs |
| --- | --- | --- |
| `gniazdo-be` (this) | NestJS API | shared docs in `docs/` |
| `../gniazdo-fe` | Astro site | UI material only (`docs/routes.md`, `docs/UI_references/`) |

Backend and frontend are **separate repos**; all shared docs (product, architecture, data model, compliance, decisions) live here.

Why: each app deploys on its own and nothing needs restructuring now. A monorepo would allow importing shared types directly, but types are generated from the OpenAPI spec instead ([architecture](docs/architecture.md#connections)). A separate docs-only repo was too much overhead for now; `docs/` is self-contained so it can move later.

Each repo has a `CONTEXT.md` with notes and domain knowledge for AI agents.

## Docs

| File | Contents |
| --- | --- |
| [docs/product.md](docs/product.md) | What the product is, who it serves, what gets rated |
| [docs/architecture.md](docs/architecture.md) | Components, connections, main flows |
| [docs/data-model.md](docs/data-model.md) | Schema with the reasoning behind it |
| [docs/compliance.md](docs/compliance.md) | GDPR, DSA, Omnibus, content rules, go-live checklist |
| [docs/open-questions.md](docs/open-questions.md) | Questions not decided yet |
| [docs/decisions/](docs/decisions/) | Architecture decision records (cross-cutting decisions) |
| [ROADMAP.md](ROADMAP.md) | What to build, in order |
| [CONTEXT.md](CONTEXT.md) | Notes for AI agents |

## Setup

```bash
pnpm install
cp .env.example .env
```

## Run

```bash
pnpm run start        # development
pnpm run start:dev    # watch mode
pnpm run start:prod   # production (after pnpm run build)
```

## Test, lint, format

```bash
pnpm run test         # unit
pnpm run test:e2e     # e2e
pnpm run test:cov     # coverage
pnpm run lint         # oxlint
pnpm run fmt          # oxfmt
```
