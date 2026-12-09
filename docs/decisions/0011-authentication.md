# 0011 — Authentication: email + password, server-side sessions

- **Status:** accepted
- **Date:** 2026-12-09
- **Affects:** [architecture.md](../architecture.md#authentication), [data-model.md](../data-model.md), [compliance.md](../compliance.md), [open-questions.md](../open-questions.md)

## Context and problem

The browser talks to `/api` with a session in an HttpOnly cookie ([0007](0007-api-structure.md)); posting needs a verified email ([0008](0008-verification.md)); deleting an account deletes everything ([0009](0009-moderation-and-deletion.md)). We need sign-up, sign-in, email verification, "where you're signed in" and account deletion, while storing as little as possible and never leaking whether an address is registered at sign-in.

## Considered options

- **Library:** **`@nestjs/authentication`** (first-party, no third-party dependencies: global guard, scrypt `PasswordHasher`, cookie sessions, email-token links, audit events) vs Passport + `@nestjs/jwt` + bcrypt (more pieces to assemble and get wrong) vs a hosted identity provider (another processor holding every user's email, a DPA, cost).
- **Credential:** **opaque session token in an HttpOnly cookie, sessions stored server-side** vs JWT in a cookie (can't be revoked before it expires; "sign out everywhere" and account deletion would lag).
- **Session storage:** **Postgres** (the tables we already run, cascade-deleted with the user) vs Redis (new infrastructure; [architecture.md](../architecture.md#caching-later-only-if-needed) says start without it).
- **Authorization:** `@nestjs/authorization` now vs **later** — it denies every route without a policy; nothing needs ownership rules until reviews exist.

## Decision outcome

- `@nestjs/authentication` with `SessionCookieProvider`. Its global guard closes every route; public ones are marked `@Public()`.
- Passwords: scrypt (`$scrypt$…`, rehashed on sign-in when the cost is raised). Length 8–128 at sign-up only. Wrong password and unknown email get the same 401 with the same timing.
- Sessions: `__Host-sid` cookie (HttpOnly, Secure, SameSite=Lax), 30 days absolute, 7 days idle. Only the SHA-256 of the token is stored, with the user agent for the sessions page (no IP). Cookies on cross-origin writes count as signed out; the web app's origin (`WEB_APP_URL`) is trusted.
- Email verification: single-use 24 h links, only the token's SHA-256 stored, bound to the address they were sent to. The link opens a frontend page that POSTs the token back (mail scanners follow GET links).
- Account deletion needs the password again, signs out everywhere, then hard-deletes the user (sessions and tokens cascade).
- Mail goes through a `Mailer` interface; Mailpit locally. The production provider is Q21.
- `@nestjs/authorization` comes with the reviews module.

### Consequences

- Good: no third-party auth code or provider; revocation is immediate (session read on every request); a database dump holds no usable session or link tokens.
- Good: one DB read per request for the session plus one for the user; fine at our scale.
- Bad: sign-up answers 409 for a registered address, so it reveals that the address has an account. Accepted for the MVP (accounts are not public); the alternative is answering sign-up the same either way and emailing the owner.
- Bad: no rate limiting yet on sign-in and sign-up; required before go-live ([compliance.md](../compliance.md#go-live-checklist)).
