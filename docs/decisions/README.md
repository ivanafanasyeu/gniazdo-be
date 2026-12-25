# Decisions

Architecture decision records (ADRs), in [MADR](https://adr.github.io/madr/) style.

## When to write one

Only for decisions that **span several docs**, so no single living doc can own the reasoning. Anything else goes straight into the doc it belongs to, with its reasoning next to it (e.g. [data-model.md](../data-model.md), [architecture.md](../architecture.md)).

Living docs describe what the system **is**; ADRs record **why** a cross-cutting choice was made and what was rejected. ADRs are not edited after acceptance — a changed decision gets a new ADR that supersedes the old one.

Numbers are never reused; gaps are decisions that were folded into living docs.

## Index

| #                                              | Decision                                                                                  | Status   |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- | -------- |
| [0007](0007-api-structure.md)                  | One domain layer, separate APIs per consumer                                              | accepted |
| [0008](0008-verification.md)                   | Verification: email in MVP, identity and residence later, no documents kept               | accepted |
| [0009](0009-moderation-and-deletion.md)        | Hybrid moderation and hard deletion                                                       | accepted |
| [0011](0011-authentication.md)                 | Email + password, server-side sessions in an HttpOnly cookie                              | accepted |
| [0012](0012-geocoder.md)                       | Photon as the geocoder; our own server in production                                      | accepted |
| [0013](0013-review-holding.md)                 | Hold reviews only for personal data; amends 0009                                          | accepted |
| [0014](0014-hosting.md)                        | EU VPS (OVH or Hetzner); Photon on its own VPS                                            | accepted |
| [0015](0015-building-scores.md)                | Building scores are plain averages, calculated when read                                  | accepted |
| [0016](0016-account-deletion-and-passwords.md) | Deletion by emailed link, unverified accounts expire, 15-character passwords; amends 0011 | accepted |
| [0017](0017-map.md)                            | Map: MapLibre with our own Protomaps file, served through the app VPS                     | accepted |
| [0018](0018-map-buildings.md)                  | Map buildings: one endpoint, grid groups at every zoom, no city layer                     | accepted |
| [0019](0019-error-tracking.md)                 | Error tracking: Sentry cloud (EU), API errors only                                        | accepted |
| [0020](0020-launch-countries.md)               | Launch with Poland only                                                                   | accepted |
| [0021](0021-api-domain.md)                     | The API under `/api` on the site's domain, not a subdomain                                | accepted |
| [0022](0022-linking-organizations.md)          | Linking organizations: reviewers name them, an admin confirms                             | accepted |
| [0023](0023-admin-tools.md)                    | Admin work through command-line tools, no admin interface yet                             | accepted |
| [0024](0024-leaked-passwords.md)               | Refuse leaked passwords from a local list; amends 0016                                    | accepted |
| [0025](0025-reports.md)                        | Reports: anyone can report, one decision per review, no moderator hold                    | accepted |
| [0026](0026-api-client.md)                     | The frontend's API client: openapi-typescript and openapi-fetch                           | accepted |

## Template

```markdown
# NNNN — Title

- **Status:** proposed | accepted | superseded by NNNN
- **Date:** YYYY-MM-DD
- **Affects:** links to the docs this changes

## Context and problem

What forces the decision.

## Considered options

- Option A — trade-off
- Option B — trade-off

## Decision outcome

Chosen option and why.

### Consequences

- Good: …
- Bad: …
```
