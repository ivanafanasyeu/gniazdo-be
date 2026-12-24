# 0023 — Admin work through command-line tools, no admin interface yet

- **Status:** accepted
- **Date:** 2026-12-24
- **Affects:** [architecture.md](../architecture.md#admin), [compliance.md](../compliance.md#go-live-checklist) (admin tool), [0022](0022-linking-organizations.md), TODO.md (G11)

## Context and problem

Reports must be resolved, with a statement of reasons sent to the author (DSA, [0009](0009-moderation-and-deletion.md)), and organizations confirmed and merged ([0022](0022-linking-organizations.md)). For months the only admin is the project's owner. An admin interface on the internet is the most attractive target the site would have, and building one is work that adds nothing for visitors.

## Considered options

- **Admin pages in the site** (`/admin`, an `admin` role): one sign-in and one app. Common (Mastodon, Discourse, Django admin), but admin routes are reachable from the internet and every page is more frontend code.
- **A separate admin app**: smaller public attack surface, its own deployment. Worth it once several people moderate.
- **Command-line tools plus a database viewer**: no interface to build and nothing admin-related reachable from the internet.

## Decision outcome

**Command-line tools and a database viewer**, until volunteers moderate too.

- Admin actions are commands of the API, `pnpm admin <command>` (for example `reports:list`, `reports:resolve`, `orgs:confirm`, `orgs:merge`). They start the app's modules without the HTTP server (Nest's `createApplicationContext`), so they reuse the services, validation and mailer, and a statement of reasons goes out in the author's language like every other email. No new dependency.
- Reading data: any PostgreSQL client (TablePlus, DBeaver, pgAdmin). In production through an SSH tunnel, with a read-only database role; writes go through the commands, so their rules hold.
- In production both run over SSH on the app VPS. No admin route, role or page exists in the API.
- **Later**, when more people moderate: `/api/admin/*` behind an `admin` role and a separate admin app calling it, reusing the services the commands already use.

### Consequences

- Good: nothing for an attacker to find on the website; least code.
- Good: the commands are the services the future admin API will call, so nothing is thrown away.
- Bad: only someone with SSH access to the server can moderate, and only from a computer. A volunteer can't be given access without this decision changing.
