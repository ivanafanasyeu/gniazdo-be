# 0016 — Account deletion by emailed link, unverified accounts expire, password length

- **Status:** accepted
- **Date:** 2026-12-17
- **Affects:** [architecture.md](../architecture.md#authentication), [data-model.md](../data-model.md#email_tokens), [compliance.md](../compliance.md#accounts); amends [0011](0011-authentication.md)

## Context and problem

Deletion is immediate and can't be undone ([0009](0009-moderation-and-deletion.md)), but 0011 asked only for the password, so a leaked password was enough to erase an account and all its reviews. Accounts that never confirm their email (bots, mistyped addresses) stayed forever. Sign-up accepted 8-character passwords.

## Considered options

**Confirming deletion**

- Password only (0011) — a leaked password is enough.
- Emailed link only — no password needed, so a stolen session can send the emails, and access to the mailbox finishes the job.
- **Password, then an emailed link** — needs both the password and the mailbox.

**Deleting an unverified account**

- The same link — it can never reach a mistyped address, and the right to erasure still applies.
- **Password only** — such an account can't have reviews, so little is lost if someone misuses it.

**Accounts that stay unverified**

- Keep them — personal data with no purpose.
- **Delete them after a fixed time.**

**Password rules**

- 12 characters with upper and lower case, a number and a symbol — pushes people to predictable passwords (`Password123!`); OWASP and NIST SP 800-63B advise against such rules.
- **At least 15 characters of any kind** — the NIST and OWASP minimum without a second factor.
- Also refusing common and leaked passwords — NIST requires it; postponed until after the release ([ROADMAP.md](../../ROADMAP.md)).

## Decision outcome

- **Verified account:** the password, then a single-use link valid for 1 hour. A new link replaces the previous one. The link opens a page that deletes only after a click, because mail scanners open links. It works in a browser that isn't signed in.
- **Unverified account:** the password deletes it at once.
- **Still unverified 7 days after sign-up:** deleted by an hourly job (`@nestjs/schedule`). Asking for a new verification link doesn't extend this; the email states the limit.
- **New passwords:** 15–128 characters, counted as Unicode code points, any characters. Checked only when a password is chosen, so older ones still sign in.

### Consequences

- Good: neither a stolen session nor a leaked password alone can erase a verified account.
- Good: unconfirmed addresses aren't kept.
- Bad: a verified user who lost access to their mailbox can't delete the account themselves; they need the contact point.
- Bad: common passwords such as `passwordpassword` are accepted for now, so rate limiting on sign-in matters more.
