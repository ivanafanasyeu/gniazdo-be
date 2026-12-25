# gniazdo — compliance

Legal requirements, content rules and the go-live checklist. This is the basis for the T&C, review guidelines and privacy policy on `/documents`. It is a working analysis for planning, not legal advice.

The DSA applies from the first day reviews are **public**. A closed demo is fine; open sign-ups count as live.

## Principles

- **Store as little personal data as possible.**
- **Never keep documents** (IDs, contracts, bills) — only verification outcomes.
- **Companies may be rated; private individuals may not.**

## Review content rules

- No personal data: no neighbour names, flat numbers tied to people, phone numbers, emails.
- No reviews of private landlords as persons, no landlord names.
- Developers and managing companies may be named and rated. A company name typed by a reviewer is shown only to them until an admin confirms it is a company, not a person ([decisions/0022](decisions/0022-linking-organizations.md)).

## Moderation

Hybrid ([decisions/0009](decisions/0009-moderation-and-deletion.md)):

- Reviews publish immediately.
- Automatically held (`reviews.status = 'held'`): text with an email address or phone number ([decisions/0013](decisions/0013-review-holding.md)). Only the author sees a held review, with the reason. Bursts of reviews on one building: Q22.
- Verification is not a review status: an unverified review is published like any other, and badges come later ([decisions/0008](decisions/0008-verification.md)).
- Anyone can report a review, signed in or not ([decisions/0025](decisions/0025-reports.md)). The reporter confirms good faith; receipt and the decision are emailed if we have an address. The author never learns who reported.
- An admin decides every open report on a review at once: keep it, or remove it (`reviews.status = 'removed'`, visible only to the author, who can still delete it). A removal emails the author a statement of reasons in their language (DSA Art. 17). There is no moderator hold.

## Laws

| Law                                                 | What it requires from us                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DSA** (Digital Services Act)                      | Report mechanism for anyone (Art. 16); statement of reasons to the author when content is restricted (Art. 17); moderation rules in T&C (Art. 14); contact point (Art. 11–12). Liability exemption (Art. 6) only if we act quickly on reported illegal content. Micro/small companies are exempt from the heavier platform duties. |
| **Omnibus Directive** (2019/2161, in PL since 2023) | State publicly whether and how we ensure reviews come from real users. Fake reviews are banned.                                                                                                                                                                                                                                    |
| **GDPR**                                            | Data minimisation; right to erasure (we hard-delete, see [data-model.md](data-model.md#deletion)); ID checks involve biometric data (special category) — handled by the provider, we keep only the outcome; if AI checks documents: DPA, EU processing, zero retention, a human confirms or the user can appeal (Art. 22).         |
| **Polish civil law** (dobra osobiste)               | Companies have personal rights too — expect defamation complaints from managing companies/developers. Review revisions are the audit trail.                                                                                                                                                                                        |

## Our verification policy (to publish, Omnibus)

- MVP: every reviewer has a verified email.
- Post-MVP: optional identity verification (third-party provider) and residence verification (manual check of a bill or contract, document deleted after the check), shown as badges. Details: [decisions/0008](decisions/0008-verification.md).

## Data deletion

- User deletes a review → review, revisions and related reports/verifications are deleted immediately. GDPR allows keeping data for legal claims but does not require it; we don't keep it.
- User deletes the account → everything linked to it is deleted, except reports they made on other reviews, which lose the link.
- A signed-out reporter's email → cleared once the decision has been sent to it.
- Email not verified within 7 days of sign-up → the account is deleted automatically.
- Residence documents → deleted after the decision, auto-deleted after ~7 days at most.

## Accounts

- We store: email, scrypt password hash, language, when the email was verified; per session the token's hash, timestamps and the browser's user agent (no IP); pending email links as hashes. Details: [data-model.md](data-model.md#users), [decisions/0011](decisions/0011-authentication.md).
- Account deletion asks for the password, then for a click on an emailed link (1 hour, single use), then deletes the user and everything linked, immediately. An unverified account needs only the password, because the link may never arrive. Why: [decisions/0016](decisions/0016-account-deletion-and-passwords.md).
- Password reset: a link to the account's address (1 hour, single use). The answer is the same for an address without an account, and nothing is sent to it. Details: [architecture.md](architecture.md#authentication).

## Logs

- Application logs hold no personal data beyond the pseudonymous user id: no request bodies, headers (cookies, tokens), query strings, IP addresses or emails. Emails, passwords and tokens are redacted if code logs them by mistake. Details: [architecture.md](architecture.md#errors-and-logs).
- Where logs are stored and for how long: Q20.

## Error tracking

- Unexpected errors (5xx and crashes) go to Sentry, stored in its EU region ([decisions/0019](decisions/0019-error-tracking.md)).
- An event holds the stack trace, the method and path, the request id and the pseudonymous user id. The same rules as the logs apply: no headers, cookies, bodies, query strings, IP addresses or local variables, and emails in error messages are replaced.
- Development only until go-live: no real users' data is sent before the DPA is signed.

## Go-live checklist

- [ ] Report button on every review
- [x] `reports` table, admin commands to resolve reports ([decisions/0023](decisions/0023-admin-tools.md), [0025](decisions/0025-reports.md))
- [x] Statement of reasons sent to authors
- [ ] The sender address of our emails is a mailbox someone reads: authors and reporters contest a decision by replying
- [ ] Automatic holding of suspicious reviews
- [ ] `/documents`: T&C with moderation rules and review content rules
- [ ] `/documents`: privacy policy (incl. deletion behaviour, and that the map's use of the visitor's location stays in the browser)
- [ ] `/documents`: review verification policy
- [ ] Contact point, also for users who can't delete their account because they lost access to their mailbox
- [ ] Log storage and retention decided (Q20)
- [ ] Sentry: DPA signed, EU region, retention 30 days or less, a separate production project and DSN; privacy policy names it as a processor ([decisions/0019](decisions/0019-error-tracking.md))
- [ ] Email provider chosen, with a DPA and EU processing (Q21)
- [x] Rate limiting on sign-in, sign-up, verification resend, forgot password, account deletion, posting reviews and reporting them ([architecture.md](architecture.md#rate-limiting))
- [ ] `TRUSTED_PROXIES` set in production to the reverse proxy and the frontend server, and the frontend server forwards the visitor's address
- [ ] Our own Photon server running on its own VPS ([decisions/0012](decisions/0012-geocoder.md), [0014](decisions/0014-hosting.md)), OpenStreetMap attribution shown
- [ ] Map file of the launch countries in object storage, served through our domain, OpenStreetMap attribution on the map ([decisions/0017](decisions/0017-map.md))
- [ ] VPS provider chosen, EU data centre, DPA signed (Q23)
- [ ] Database backups: encrypted, stored off the VPS, restore tested
- [ ] Production secrets only on the app VPS, none in the repo ([SECURITY.md](../SECURITY.md))
