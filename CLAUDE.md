# gniazdo-be

NestJS 12 API (ESM, TypeScript) for gniazdo, a review platform for apartment buildings. PostgreSQL + PostGIS, MikroORM. Package manager: pnpm.

@CONTEXT.md

## Commands

- `pnpm typecheck` · `pnpm lint` · `pnpm fmt` · `pnpm test` · `pnpm test:e2e` · `pnpm build`
- A task is done only when typecheck, lint and tests pass. Hooks run format + lint after each edit and typecheck + tests when you stop.

## Where things are

- `docs/product.md` — what the product is and what gets rated
- `docs/architecture.md` — components, connections, search and review flows
- `docs/data-model.md` — schema with reasoning
- `docs/compliance.md` — GDPR, DSA, content rules, go-live checklist
- `docs/open-questions.md` — undecided questions (numbered, e.g. Q6)
- `docs/decisions/` — ADRs; template and rules in its README
- `ROADMAP.md`, `TODO.md` — what to build next
- `SECURITY.md` — how secrets are kept out of the repo (gitleaks hook + CI), where production secrets live
- Frontend is a separate repo (`../gniazdo-fe`). Don't edit it from here.

## Project choices that override defaults (including the nestjs-* skills)

- ORM: **MikroORM**. The nestjs-data skill covers Drizzle and TypeORM; don't use those. Follow the MikroORM docs.
- Observability: **no `@nestjs/observe`** (removed on purpose). Skip the Observe section of nestjs-production and don't suggest linking it.
- Format/lint: **oxfmt + oxlint** (tabs, single quotes). No Prettier or ESLint.
- Tests: **Vitest**, not Jest.
- Git: the repo uses **SHA-256** object format. `actions/checkout` can't clone it; workflows check out with plain git as in `.github/workflows/secrets.yml`.
- Auth: `@nestjs/authentication` with session cookies ([decisions/0011](docs/decisions/0011-authentication.md)). No Passport or JWT.
- Geocoder: Photon. `photon.komoot.io` is for development only; automated tests never call a real Photon ([decisions/0012](docs/decisions/0012-geocoder.md)).
- API types: the OpenAPI spec from `@nestjs/swagger` is the contract the frontend generates its client from. Don't hand-write shared types. Request and response shapes are Zod schemas (`.meta({ id })` names them); document every success and error status; use `src/auth/public.decorator.ts`'s `@Public()`, never the package's. After changing routes or schemas run `pnpm openapi:export` (`openapi.json` is committed; an e2e test fails when it's stale).

## Working rules

- Plan first for anything that touches more than one module or adds a dependency (say why it's needed).
- Docs are the source of truth. If code and a doc disagree, stop and ask. If a change alters what a doc describes, update the doc in the same change.
- When an open question is settled: write a new ADR in `docs/decisions/` and remove the question from `open-questions.md`. Never edit an accepted ADR; never reuse a number.
- One feature = one module folder (`src/<feature>/`) with its tests next to the code.
- Secrets: never read `.env`; `.env.example` lists the variable names.
- Comments explain only what the code can't: why it's done this way, a constraint, a security or GDPR reason, a link to a doc/ADR/open question. Don't restate a name, a signature or what the next line visibly does (`/** Sends a new link to the user. */` on `resendVerification()`, `/** The signed-in user. */` on `me()`). No section-divider comments. If unsure, leave it out.
