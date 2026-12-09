# 0009 — Hybrid moderation and hard deletion

- **Status:** accepted
- **Date:** 2026-11-29
- **Affects:** [compliance.md](../compliance.md), [data-model.md](../data-model.md#deletion), [ROADMAP.md](../../ROADMAP.md)

## Context and problem

Once reviews are public the DSA applies (report mechanism, statement of reasons, act quickly on illegal content). Defamation complaints from companies are likely. Reviews may contain personal data of neighbours or landlords. Goal: store as little personal data as possible.

## Considered options

**Moderation**

- Pre-moderation (every review waits) — safest, slow for users.
- Post-moderation (publish, act on reports) — standard, riskier.
- **Hybrid** — publish immediately, automatically hold suspicious reviews.

**Deletion**

- Soft delete and keep for a period for legal claims (GDPR Art. 17(3)(e) allows it).
- **Hard delete immediately.**
- On account deletion: anonymise and keep reviews vs **delete them**.

**Delete-and-recreate abuse** (re-posting to wipe history, re-registering)

- Cooldown per user and building (stores a row per deletion).
- Hash of deleted emails for ~30 days (still personal data).
- **Nothing extra** — rely on holding reviews from new accounts; identity verification later.

## Decision outcome

- **Hybrid moderation.** Rules and holding criteria: [compliance.md](../compliance.md#moderation).
- **Hard delete, nothing kept** — for reviews (with revisions) and for accounts (with all their reviews). Keeping is allowed by GDPR but not required.
- **No extra anti-abuse data in the MVP.** Post-MVP identity verification (one person = one account) is the real fix ([0008](0008-verification.md)).
- **Timing:** `reviews.status` in the MVP schema; reports, statement of reasons, admin tool and `/documents` before go-live with real users; official company replies post-MVP (needs verified company accounts).

### Consequences

- Good: minimal data; fast publishing; matches what users expect from "delete".
- Bad: no evidence left if a dispute arises after deletion (the content is gone too, so the harm has stopped); delete-and-recreate is possible until identity verification exists.
