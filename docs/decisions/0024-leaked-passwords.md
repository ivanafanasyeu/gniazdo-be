# 0024 — Refuse leaked passwords from a local list

- **Status:** accepted
- **Date:** 2026-12-24
- **Affects:** [0016](0016-account-deletion-and-passwords.md) (amends its password rule), [architecture.md](../architecture.md#authentication), ROADMAP.md, frontend sign-up and reset forms

## Context and problem

[0016](0016-account-deletion-and-passwords.md) asks for 15–128 characters of any kind and nothing else, as NIST SP 800-63B advises. The same guidance also asks to refuse passwords known from breaches: a long password is no protection if it is in every attacker's list ("correcthorsebatterystaple"). Sign-in must keep working for passwords set under older rules.

## Considered options

- **Have I Been Pwned's range API**: the largest list, and only the first 5 characters of the password's SHA-1 leave the server. But each sign-up depends on an outside service, and its answer can be watched or delayed.
- **The whole 10-million-line lists**: about 256 000 entries of 15+ characters, 4.5 MB in git. Most of the tail appears once in the leaks, so it adds little.
- **A short local list**: the 15–128 character passwords among the first million of two SecLists lists, about 16 000 entries, 280 KB.

## Decision outcome

**A short local list**, `src/auth/common-passwords.txt`, with where it comes from and its MIT licence in `common-passwords.NOTICE.md`.

- Stored lowercase without whitespace, and passwords are compared the same way, so "Correct Horse Battery Staple" is refused too.
- Plain text, not hashes: the list is public, and plain text can be reviewed in a diff.
- Checked at sign-up (before the email, so the answer says nothing about existing accounts) and at password reset (the link stays usable). Sign-in is not checked.
- The answer is 400 `PASSWORD_TOO_COMMON` with a `password` detail. A separate code, because the frontend can't check the list itself and must show its own message.
- Only entries of 15 characters or more are kept: shorter ones are refused anyway.

### Consequences

- Good: no outside service and no network call when a password is chosen.
- Good: small enough to keep in git and load at startup in a few milliseconds.
- Bad: a leaked password that isn't among the most common is accepted. The list can be regenerated from newer leaks with the steps in the notice.
