# gniazdo — architecture

Related: [product.md](product.md) · [data-model.md](data-model.md) · [compliance.md](compliance.md) · [open-questions.md](open-questions.md) · [decisions/](decisions/)

## Components

- **gniazdo-fe** — Astro site. Mostly server-rendered pages built from the URL; small interactive parts (account, forms). Pages: `../gniazdo-fe/docs/routes.md`.
- **gniazdo-be** — NestJS API, modular monolith.
- **PostgreSQL + PostGIS** — main store (`geography` type for building location).
- **Geocoder** — OSM-based address autocomplete behind a `GeocodingProvider` interface (see below).
- **Map** — MapLibre in the browser draws an OSM-based map file that we host; reviewed buildings come from the API ([Map](#map)).
- **Hosting** — EU VPS (OVH or Hetzner): one for the app and database, one for Photon ([Deployment](#deployment)).
- **Post-MVP:** ID verification provider (Q17), object storage + job queue for residence documents, B2B clients via public API / MCP.

## Backend structure

One domain layer, thin entry points per consumer. Why and alternatives: [decisions/0007](decisions/0007-api-structure.md).

```
 browser ──▶ /api         (internal BFF, session cookie)      ┐
 partner ──▶ /public/v1   (stable REST, API key)  post-MVP    ├─▶ domain services ─▶ Postgres, geocoder, ID provider
 AI agent──▶ MCP server   (post-MVP)                          ┘
```

MVP builds only the domain services and `/api`.

## Connections

- **gniazdo-fe ↔ gniazdo-be:** `/api` on the site's domain (no subdomain), sessions in http-only cookies, no CORS ([decisions/0021](decisions/0021-api-domain.md)). The browser's calls reach the API through the reverse proxy (in development, the Astro dev server); pages rendered on the server call it at `API_URL`.
- **API types:** gniazdo-be generates an OpenAPI spec with `@nestjs/swagger`; gniazdo-fe generates a typed client from it with openapi-typescript and openapi-fetch ([decisions/0026](decisions/0026-api-client.md)). The spec is the single source of truth — needed because BE and FE are separate repos and can't import each other's types.
  - Built from the controllers: request and response shapes are the same Zod schemas that validate requests (`@Body({ schema })`, `@ApiOkResponse({ standardSchema })`), named with `.meta({ id })`. No hand-written DTO classes.
  - Committed as `openapi.json` (`pnpm openapi:export`); an e2e test fails when it is stale, so every contract change shows in the diff. Served at `/api/docs` (UI) and `/api/docs-json` outside production only: `/api` is internal ([decisions/0007](decisions/0007-api-structure.md)).
  - Routes need the session cookie unless marked with `src/auth/public.decorator.ts`'s `@Public()`, which also marks them anonymous in the spec.
- **Post-MVP:** `/public/v1` with API keys (Q12) and an MCP server (Q5).

## Authentication

Email + password, server-side sessions in an HttpOnly cookie ([decisions/0011](decisions/0011-authentication.md)). Code: `src/auth/`, `src/users/`, `src/mail/`.

- Every route needs a session unless marked `@Public()`. Posting needs a verified email: `@Authenticate({ verifiedEmail: true })` (403 `email_unverified`).
- Endpoints (under `/api`): `POST auth/sign-up` (signs in, mails a link), `POST auth/sign-in`, `POST auth/sign-out`, `POST auth/verify-email` (token from the link), `POST auth/verify-email/resend`, `POST auth/forgot-password` (mails a reset link), `POST auth/reset-password` (token from the link and the new password), `GET auth/sessions`, `DELETE auth/sessions/:id`, `POST auth/sessions/sign-out-everywhere`, `GET me`, `PATCH me` (`{ language }`), `DELETE me` (password required; mails a deletion link), `POST me/confirm-deletion` (token from the link).

```
sign-up ─▶ users row (scrypt hash) ─▶ session cookie ─▶ email with {WEB_APP_URL}/{language}/verify-email?token=…
                                                                  ↓ user opens it; the page POSTs the token
                                         POST /api/auth/verify-email ─▶ users.email_verified_at = now()

DELETE /api/me + password ─┬─ verified ───▶ email with {WEB_APP_URL}/{language}/delete-account?token=… (1 h)
                           │                         ↓ user confirms on the page; it POSTs the token
                           │                POST /api/me/confirm-deletion ─▶ users row deleted, the rest cascades
                           └─ unverified ─▶ deleted at once

POST /api/auth/forgot-password ─▶ 204 always; if the account exists, email with {WEB_APP_URL}/{language}/reset-password?token=… (1 h)
                                                         ↓ user types a new password; the page POSTs it with the token
                                  POST /api/auth/reset-password ─▶ new hash, every session ended, email verified
```

- **Unverified accounts** are deleted 7 days after sign-up by an hourly job (`src/users/unverified-accounts.cleanup.ts`, `@nestjs/schedule`). It is one conditional `DELETE`, so it can run on several instances at once. Why: [decisions/0016](decisions/0016-account-deletion-and-passwords.md).
- **Language:** emails are written in the account's language, and their links open the frontend's pages in it. It is one of `en`, `pl`, `uk`, `be`, the frontend's locales. Set at sign-up (default `en`), changed with `PATCH me`. Texts: `src/mail/messages/`. Times in emails are UTC, because the account has no time zone.
- **Password reset:** the account lookup and the email happen after the answer, so neither the answer nor its timing reveals who has an account. A new request doesn't cancel earlier links, or a stranger could keep breaking the owner's. A reset cancels the other reset links and any pending account deletion link (whoever knew the old password may have asked for it), and verifies the email, because the link proved the mailbox. It doesn't sign in.
- **New passwords:** 15–128 characters of any kind, and not on a list of about 16 000 long leaked passwords, compared without case or spaces (400 `PASSWORD_TOO_COMMON`, [decisions/0024](decisions/0024-leaked-passwords.md)). Checked only when a password is chosen: at sign-up and reset.
- **Mail:** a `Mailer` interface. Locally Mailpit (`pnpm mail:up`, inbox at http://localhost:8025); tests use an in-memory mailer. Production provider: Q21.
- **Cross-site requests:** refused for every write before it reaches the app ([Security](#security)). On top of that, a cookie on a cross-origin write counts as no session; `WEB_APP_URL`'s origin is trusted ([decisions/0021](decisions/0021-api-domain.md)).

## Errors and logs

- **One error body** for every error (`src/errors/`): `{ statusCode, error, message, code?, details?, requestId }`. Clients branch on `code` (e.g. `VALIDATION_FAILED`, `EMAIL_TAKEN`), never on `message`. Validation errors are 400 `VALIDATION_FAILED` with `details: [{ path, message }]`. Unexpected errors are a bare 500; the cause is only logged. The body is part of the OpenAPI contract (`ErrorResponse`).
- **Request id** on every response (`X-Request-Id`, also `requestId` in error bodies). An incoming `X-Request-Id` is reused only if it is a UUID.
- **Structured logs** with Pino (`src/logger/`): JSON, pretty in development. A request is logged as method, path (no query string), status, duration, request id and, when signed in, the user id; no headers, bodies or IP addresses. Auth events (sign-in, sign-out, email verified, password reset) are logged with ids only. ORM query logs (development only) show SQL without values. Emails, passwords and tokens are redacted if app code logs them anyway ([compliance.md](compliance.md#logs)). `/health` and `/ready` are not logged.
- **Error tracking** with Sentry (`src/observability/`, [decisions/0019](decisions/0019-error-tracking.md)): every error that ends as a 5xx, and every crash, goes to Sentry with its stack trace, method and path, `requestId` and, when signed in, the user id. 4xx are not reported. Nothing else about the request or the user is sent ([compliance.md](compliance.md#error-tracking)). Off unless `SENTRY_DSN` is set.
- **Later:** request performance metrics (TODO.md).

## Security

Code: `configureApp` in `src/app.setup.ts`, with Nest's built-in protections, so no helmet or CSRF package.

- **Cross-site writes** (`app.enableCsrfProtection()`): a POST, PUT, PATCH or DELETE is refused with 403 when the browser reports it as coming from another site (`Sec-Fetch-Site`), or, without that header, when its `Origin` doesn't match the host. `WEB_APP_URL`'s origin is trusted. Reads, and clients that send neither header (curl, the frontend's server-side calls), pass. No tokens: every current browser sends these headers. It covers public routes too (sign-up, forgot-password), where a session check alone wouldn't help. The check runs before any middleware, so a refused request gets the common error body but no request id, and isn't in the request log.
- **No CORS**: the site and the API share one domain ([decisions/0021](decisions/0021-api-domain.md)), so the API sends no `Access-Control-*` headers.
- **Response headers** (`app.useSecurityHeaders()`, helmet's set and defaults) on every response, errors included: `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` (the API serves JSON only), `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `Cross-Origin-Resource-Policy: same-origin` and the rest of helmet's defaults; no `X-Powered-By`. Swagger UI (`/api/docs`, outside production) gets a policy that lets it load its own scripts and styles.
- The site's own Content-Security-Policy is set by the frontend (Astro).

## Rate limiting

Code: `src/rate-limit/`. `@nestjs/throttler` with counters in memory, which is right for one API instance; several would need a shared store. Every route except `/health` and `/ready` has a limit per visitor address and per route: 300 a minute by default, lower where a request sends mail, checks a password or reaches the geocoder. The numbers are in `src/rate-limit/limits.ts`.

| Route                                                        | Limit                        |
| ------------------------------------------------------------ | ---------------------------- |
| `POST auth/sign-in`                                          | 20 per 15 min                |
| `POST auth/sign-up`                                          | 10 per hour                  |
| `POST auth/verify-email/resend`, `POST auth/forgot-password` | 5 per hour (each sends mail) |
| `POST auth/reset-password`                                   | 10 per 15 min                |
| `DELETE me`                                                  | 5 per hour                   |
| `POST reviews`                                               | 20 per hour                  |
| `GET search`, `GET buildings/lookup`                         | 60 a minute                  |

Over a limit: 429 `TOO_MANY_REQUESTS` with `Retry-After` in seconds. IPv6 addresses are counted per /64, which is what one household usually gets.

**Visitor address.** Every request reaches the API through the reverse proxy or the frontend server ([decisions/0021](decisions/0021-api-domain.md)), so without help all visitors would share one limit. The frontend server forwards the visitor's address in `X-Forwarded-For`. The API reads it only from the proxies listed in `TRUSTED_PROXIES`: IPs, CIDR ranges or `loopback`/`linklocal`/`uniquelocal`, never a hop count. With a hop count, Express takes an address from the header whoever connects, so a visitor reaching the API directly could choose their own. Empty means no one is trusted and the connecting address counts. List every proxy between the visitor and the API: the reverse proxy and the frontend server.

## Geocoding

[Photon](https://github.com/komoot/photon) (OSM-based), behind a `GeocodingProvider` interface so switching touches only the adapter ([decisions/0012](decisions/0012-geocoder.md)). Code: `src/geocoding/`. Server: `PHOTON_URL`.

| Environment     | Server                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production      | Our own Photon on a separate VPS ([decisions/0014](decisions/0014-hosting.md)). The app refuses to start without `PHOTON_URL` or with the public server |
| Development     | Public `photon.komoot.io`. **Development only**: shared, for occasional use, bans heavy users                                                           |
| Automated tests | Never a real one: a fake geocoder, and saved responses for the adapter                                                                                  |

Limits on the public server, per running app: 1 request per second, 500 per day. On any server: answers are cached for 24 hours (in memory), and after a 429 or 403 nothing is sent for 10 minutes. Over a limit, or when Photon is down, the API answers 503. A suggestion waits at most 1 second for its turn, a lookup 3. Only the typed address and building coordinates are sent, nothing about the user.

Why not the others:

- **Public Nominatim** — usage policy forbids autocomplete, 1 req/s.
- **Google Places** — terms require a Google map and restrict storage; expensive; against the no-Google preference.
- **PRG (Polish official address points)** — great for Poland, but doesn't cover the EU.

## Map

The frontend's map page: MapLibre GL JS in the browser draws a Protomaps file (PMTiles, OpenStreetMap data) that we host ([decisions/0017](decisions/0017-map.md)). Same data source as Photon, separate copy: Photon's can't draw a map. Update both on the same schedule.

| Environment | Map file                                                                                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production  | The supported countries, cut to their borders, in S3-compatible object storage from the VPS provider, served through the app VPS's reverse proxy (range requests). Visitors reach only our domain |
| Development | Poland, a local file outside the image and git                                                                                                                                                    |

Reviewed buildings come from the API and are drawn over the map ([decisions/0018](decisions/0018-map-buildings.md)). The visitor's exact position stays in the browser: the API gets only the visible area.

Code: `src/map/`. `GET map/buildings?bbox=west,south,east,north&zoom=` (public):

- Only buildings with a published review, in any country.
- Up to 200 in the area: each building with its id, position, address, overall score (as on the building page) and number of published reviews.
- More: groups on a grid of 360 / 2^(zoom+2) degrees, a quarter of a map tile. The area is widened to whole cells, so the same view gets the same answer. A cell with one building returns the building; a group has a count, its buildings' mean position and bounds, and no score.
- `zoom` is a whole number 0–22. An area more than 64 cells wide or tall for its zoom is refused (400), as is one crossing the antimeridian.
- The area is a lat/lng rectangle compared as geometry, served by `idx_buildings_location_geom`.

## Address search and building lookup

Addresses are not stored as a library up front. Suggestions come from the geocoder; the `buildings` table fills itself over time, so repeat searches stop hitting the external service.

Code: `src/search/`, `src/buildings/`. Endpoints (under `/api`, both public):

- `GET search?q=&country=PL` — up to 10 suggestions while typing. `country` is required: streets repeat between countries. An item's `building` goes to `POST reviews` unchanged: `{ id }` when we have it, the OSM reference when not.
- `GET buildings/lookup?source=osm&externalId=&lat=&lng=` — the address of a picked suggestion, for a page opened from a link. The address never comes from the link itself: anyone could write anything there.

Search:

```
[Frontend input + debounce 300ms]
        ↓
[GET /api/search?q=&country=]
        ↓
  1. Query buildings (address_search)      ← fast, free
  2. If < 3 results, or the typed house number isn't among them → call geocoder
  3. Return merged, deduplicated list, the typed house number first
```

- Accents are optional ("zlota" finds "Złota") and every typed word must start a word of the address, so it works while typing. Column and index: [data-model.md](data-model.md#buildings).
- The house number rule in step 2: with Złota 40, 44 and 46 known, "Złota 4" must still offer number 4.
- A geocoder result we already have (same rules as below) is returned as ours, with its number of published reviews.
- Geocoder down: our own results with `incomplete: true`, or 503 when there are none.

Selection:

```
User picks a suggestion
        ↓
has an id → building page
no id     → "no reviews yet" + option to add a review
        ↓ only if the user submits a review
Look up buildings by (source, external_id)
        ↓ not found?
Fallback: same country + house number within ~15 m
        ↓ not found?
INSERT building + review (one transaction)
```

The client sends only which suggestion was picked (OSM id and coordinates). If the building is new, the server fetches its address from the geocoder itself, so a client can't store a made-up one. It needs a house number and a supported country (Poland for now, `src/geocoding/supported-countries.ts`).

A building row is created only when the first review is submitted, never on search alone. Identity rules: `buildings` in [data-model.md](data-model.md).

The lookup-or-create runs on the primary inside the review transaction, so concurrent first reviews don't create duplicates: `INSERT … ON CONFLICT (source, external_id)` for exact matches, `pg_advisory_xact_lock` (country + normalised street + house number) around the ~15 m fallback.

## Reviews

Code: `src/reviews/`. Endpoints (under `/api`):

- `POST reviews` — verified email needed. Published at once, or held when the text has an email or phone number ([decisions/0013](decisions/0013-review-holding.md)).
- `GET reviews/:id` — anyone; a held or removed review only for its author (404 for others).
- `GET buildings/:id/reviews?cursor=&limit=` — published ones, newest first.
- `PUT reviews/:id` — author only, the whole form; the building can't change. Checked for personal data again, so removing it publishes a held review. A review removed by moderation can't be edited (409).
- `DELETE reviews/:id` — author only; deleted with its history at once. The building stays.
- `GET me/reviews` — your reviews, held and removed ones included.

Responses never carry the author's id or email, only `isMine`. Each has its building's address, so a list needs no extra requests.

## Reports

Code: `src/reports/` ([decisions/0025](decisions/0025-reports.md)).

- `POST reviews/:id/reports` — anyone, signed in or not; 202. Only published reviews (404 otherwise); not your own (403); one open report per signed-in user and review (409). A confirmation goes to the account's email, or to the email a signed-out reporter typed; `confirmationSent` in the answer says whether it went out.
- Decisions are admin commands ([Admin](#admin)); a removal sets `reviews.status = 'removed'`, which hides the review from everyone but its author and from the scores, map and search.

## Scores

Code: `src/scores/`. `GET buildings/:id` has `scores`: the number of published reviews, an overall score, and per category the average and how many rated it. Plain averages, calculated when read ([decisions/0015](decisions/0015-building-scores.md)).

## Residence verification (post-MVP)

Manual check of a utility bill or contract; the document is never kept ([decisions/0008](decisions/0008-verification.md)). "Claim check" pattern:

```
User uploads file ─▶ object storage (S3-compatible, encrypted, lifecycle auto-delete ~7 days)
        │
        └─▶ job queue (pg-boss or BullMQ) ── only the file reference
                    ↓
        reviewer (person, or AI pre-check + person) opens a short-lived presigned URL
                    ↓
        outcome saved to `verifications` ─▶ file deleted
```

Kafka is not used for this: it is an event log, not blob storage (~1 MB message default), and single messages can't be reliably deleted.

## Deployment

Two EU VPS, provider OVH or Hetzner (Q23). Why: [decisions/0014](decisions/0014-hosting.md).

```
app VPS:     internet ──HTTPS──▶ reverse proxy (TLS) ──▶ app ──▶ db (PostgreSQL + PostGIS)
                                                          │      migrate (one-shot, per release)
                                                          │
                                                          │ private network / firewall allowlist
                                                          ▼
Photon VPS:                                            Photon (OSM extract), not reachable from the internet
```

- The app VPS runs `docker-compose.yml`'s services: `db` → `migrate` → `app` (migrations as a release step, never on boot).
- The reverse proxy serves one domain for every country: `/api/*` goes to the API, everything else to the frontend server ([decisions/0021](decisions/0021-api-domain.md)).
- Photon gets its own server: much more RAM and disk than the API, its own update schedule, and re-indexing can't slow the API. `PHOTON_URL` is its private address.
- The map file sits in object storage from the same provider and is served by the app VPS's reverse proxy ([Map](#map)).
- Production secrets live only on the app VPS, in a root-owned env file passed with `docker compose --env-file` ([SECURITY.md](../SECURITY.md)).
- Backups of the database are encrypted and stored off the VPS. Logs: Q20. Mail provider: Q21.

## Admin

No admin routes, roles or pages ([decisions/0023](decisions/0023-admin-tools.md)). Admin actions are commands, `pnpm admin <command>`, that start the app's modules without the HTTP server and reuse its services and mailer; in production they run over SSH on the app VPS. Data is read with a PostgreSQL client through an SSH tunnel and a read-only role. Code: `src/admin/`; its module loads only config, the database and what the commands use, so no HTTP server, rate limits or scheduled jobs start.

The commands run the built code (`pnpm build` first; in the container, `node dist/admin/main.js`):

- `pnpm admin reports:list [--all]` — open reports grouped by review.
- `pnpm admin reports:show <report-id>` — the report, the review's text, its author's language and its other reports.
- `pnpm admin reports:resolve <report-id> --keep --reason "…"` or `--remove --ground <reason> --reason "…"` — decides every open report on the review and sends the emails ([decisions/0025](decisions/0025-reports.md)). Exits with 1 and names any email that failed; the decision is saved either way.

Organization commands come with G8 ([decisions/0022](decisions/0022-linking-organizations.md)).

## Caching (later, only if needed)

Start without Redis. Add it only when metrics show repeated identical queries under load.

```
Client → Redis (TTL 24h, key "suggest:{country}:{query_prefix}")
              ↓ miss
         DB
              ↓ miss
         Geocoder → save to DB + Redis
```
