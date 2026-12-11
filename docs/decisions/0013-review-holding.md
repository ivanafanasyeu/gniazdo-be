# 0013 — Hold reviews only for personal data

- **Status:** accepted
- **Date:** 2026-12-10
- **Affects:** [compliance.md](../compliance.md#moderation), [data-model.md](../data-model.md#reviews). Replaces the reliance on holding new accounts' reviews in [0009](0009-moderation-and-deletion.md); the rest of 0009 stands.

## Context and problem

0009 publishes reviews at once and holds suspicious ones, including those from brand-new accounts. Most people sign up because they want to post a review, so that rule would hide the first review of nearly everyone.

## Considered options

- **Hold new accounts' reviews** — slows down fakes; breaks the main feature for real users.
- **Hold bursts of reviews on one building** — may catch campaigns; thresholds are a guess without real traffic.
- **Hold only text with personal data** — predictable, and the author can fix it.

## Decision outcome

Hold a review only when its text contains an email address or phone number. Bursts: after the MVP (Q22).

- The author sees the held review and the reason. Taking the data out publishes it, without a moderator.
- Verification ([0008](0008-verification.md)) is separate: an unverified review is published like any other.

### Consequences

- Good: a new user sees their review online at once; no admin tool needed for holds.
- Bad: nothing automatic against fake reviews or delete-and-recreate until reports and identity verification exist. Names aren't detected.
