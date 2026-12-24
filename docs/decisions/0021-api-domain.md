# 0021 — The API under `/api` on the site's domain, not a subdomain

- **Status:** accepted
- **Date:** 2026-12-24
- **Affects:** [architecture.md](../architecture.md#connections), [architecture.md](../architecture.md#deployment), [open-questions.md](../open-questions.md) (Q15 removed), TODO.md (CORS)

## Context and problem

Q15: the site has one domain for every country. The browser can reach the API either at a subdomain, `api.<domain>` (cookie on the parent domain, CORS needed), or at a path on the site's domain, `<domain>/api`. The frontend was built on the second already: its browser client calls `/api` relative to the page, its server-side calls go to `API_URL`, and in development the Astro (Vite) server forwards `/api` to the API.

## Considered options

- **`api.` subdomain**: the API is a public origin of its own. Needs CORS with credentials, a cookie scoped to the parent domain, and a second origin to protect.
- **A path on the site's domain, `/api`**: the reverse proxy sends `/api/*` to the API and everything else to the frontend server. No CORS, the session cookie stays host-only.

## Decision outcome

**A path on the site's domain.** In production the reverse proxy on the app VPS ([0014](0014-hosting.md)) routes `/api/*` to the API; pages rendered on the server call the API over the private network (`API_URL`). In development the Astro dev server does the same forwarding.

- **No CORS.** The API sends no `Access-Control-*` headers, so a browser on another origin can't read its answers.
- **Cross-site writes** are already refused by `@nestjs/authentication` ([0011](0011-authentication.md)): a session cookie on a write from another origin counts as no session, and sign-in from another site is refused. `WEB_APP_URL`'s origin is the only one trusted.
- **Visitor address**: browser calls arrive through the reverse proxy, server-side calls through the frontend server, so `TRUSTED_PROXIES` lists both ([architecture.md](../architecture.md#rate-limiting)).
- `/api` stays internal to our site ([0007](0007-api-structure.md)); partners get `/public/v1` later.

### Consequences

- Good: one origin to secure; no CORS configuration to get wrong.
- Good: matches what the frontend already does, so nothing changes there.
- Bad: the API can't be moved to another host name without changing this decision; `/public/v1` may still get its own host later.
