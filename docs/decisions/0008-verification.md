# 0008 — Verification

- **Status:** accepted
- **Date:** 2026-11-29
- **Affects:** [product.md](../product.md), [architecture.md](../architecture.md#residence-verification-post-mvp), [data-model.md](../data-model.md), [compliance.md](../compliance.md)

## Context and problem

Fake reviews (by developers, managing companies, competitors) are the main trust risk, and the Omnibus Directive requires stating publicly how we ensure reviews come from real users. At the same time GDPR makes documents dangerous to hold: ID checks involve biometric data, contracts and bills contain third-party data (the landlord). Goal: store as little as possible.

## Considered options

- **Email** — free, proves a real inbox.
- **Identity:** in-house document check (no — biometric data) vs **third-party KYC** (Veriff, Sumsub, iDenfy, Onfido, mojeID; ~€0.5–2 per check).
- **Residence:** **manual check of a bill or contract**, then delete it (proves past or current residence) vs postcard with a code to the flat (proves current residence only, postage cost).
- **Storage for documents awaiting review:** **object storage with auto-expiry + a job queue holding only the reference** ("claim check") vs Kafka (rejected: event log, not blob storage; ~1 MB messages; single messages can't be reliably deleted).
- **Booleans vs timestamps / outcome records** for verification state.

## Decision outcome

- **MVP:** verified email required to post. Only the token hash is stored, with an expiry. Verification policy published on `/documents`.
- **Post-MVP:**
  - Identity via a third-party provider (pick: Q17). We store only the outcome and the provider reference.
  - Residence via manual check of a bill or contract. File in encrypted object storage until the decision, hard auto-delete after ~7 days even if not reviewed. Reviewer: a person, or an AI pre-check confirmed by a person.
  - Both shown as optional badges; possibly weighted in scores (Q14).
- **Schema:** `email_verified_at` instead of a boolean; post-MVP a `verifications` table with outcomes only.

### Consequences

- Good: no documents or biometrics held; legal policy is simple to state; badges add trust without blocking sign-up.
- Bad: residence check is manual work; identity checks cost money per user.
- `/verification_id` route is post-MVP. Watch the EU Digital Identity Wallet (eIDAS 2.0) as a cheaper identity option.
