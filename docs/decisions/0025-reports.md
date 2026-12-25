# 0025 — Reports: anyone can report, one decision per review, no moderator hold

- **Status:** accepted
- **Date:** 2026-12-24
- **Affects:** [compliance.md](../compliance.md#moderation), [data-model.md](../data-model.md#reports), [architecture.md](../architecture.md#reports), [0023](0023-admin-tools.md) (its first commands), TODO.md (G11), frontend report button

## Context and problem

The DSA asks a hosting service for a way for anyone to report content (Art. 16): the notice explains what is wrong and where, the reporter confirms it is made in good faith, receipt is confirmed and the decision is sent to the reporter if they left contact details. When content is restricted, its author gets a statement of reasons (Art. 17): what was restricted, the facts, the ground, whether it was automated, and how to contest it. As a micro company we are exempt from the internal complaint system and the transparency database (Art. 19). The only moderator is the project's owner, using command-line tools ([0023](0023-admin-tools.md)).

## Considered options

**Who can report**

- Signed-in users only: fewer junk reports, but the DSA says anyone, and the person named in a review rarely has an account.
- **Anyone; an email is optional when signed out.**

**What a decision covers**

- Each report on its own: the same text judged several times, and possibly differently.
- **Every open report on the review at once**: the reports are about one text.

**What a moderator can do**

- Keep, remove, or hold until the author fixes the text: the hold needs a second check after each edit, so a step for the moderator every time.
- **Keep or remove.**

**Contact details of a signed-out reporter**

- Keep them with the report: personal data with no further use once the decision is sent.
- **Clear them once the decision is sent.**

## Decision outcome

- `POST /api/reviews/:id/reports` for anyone. The reporter picks a reason (personal data, defamation, fake, spam, other) and ticks a good-faith box; details are required for "other". A signed-in reporter is contacted through their account, and a signed-out reporter at the email they typed, if any, in the language they chose. A signed-in user has one open report per review; the author can't report their own review.
- The reporter's identity is never shown to the author.
- `pnpm admin reports:resolve` decides every open report on the review at once:
  - **keep**: the review stays; the reporters get the decision and the admin's reasons.
  - **remove**: `reviews.status = 'removed'`, visible only to its author, who can't edit it but can delete it (and so post again). The author gets the statement of reasons in their language: the ground, the admin's text, that a person decided, and that they can reply to contest it or go to court. The reporters get the decision.
- **No moderator hold.** If a removed review could be fixed, its author deletes it and posts again. The automatic hold ([0013](0013-review-holding.md)) is unchanged.
- A signed-out reporter's email is cleared once the decision reached them. If sending fails, the command says so, and the email stays so the admin can write by hand.
- Reports go with their review when it is deleted. A reporter's account deletion keeps their reports, without the link.
- The admin writes the reasons in the author's language, which `reports:show` prints. Once the terms exist (`/documents`), the reasons name the rule broken.

### Consequences

- Good: the DSA's notice and statement-of-reasons duties are met with two commands and four emails.
- Good: a reporter's email is kept only for as long as it is needed.
- Bad: an email typed by a signed-out reporter isn't verified, so the confirmation can reach a stranger; the rate limit and the fixed wording keep this from being useful for spam.
- Bad: removal is final for that text. An author who would have fixed one sentence has to post again.
