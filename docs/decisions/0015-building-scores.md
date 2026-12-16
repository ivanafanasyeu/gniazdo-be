# 0015 — Building scores are plain averages

- **Status:** accepted
- **Date:** 2026-12-16
- **Affects:** [architecture.md](../architecture.md#scores), [data-model.md](../data-model.md#reviews), [open-questions.md](../open-questions.md)

## Context and problem

The building page shows an overall score and one per category. Reviews cover different periods, and most rate only some of the categories. Settles Q14.

## Considered options

- **Plain average** — easy to explain and to check by hand; an old review counts as much as a new one.
- **Recency-weighted** — closer to the building's current state; needs a formula we can't justify without real data, and is harder to explain.
- **Verified reviews count more** — there is no residence verification yet ([0008](0008-verification.md)).

## Decision outcome

**Plain average**, over published reviews only.

- Category score: the average of its ratings, with how many people rated it.
- Overall score: the average of the category averages. Categories nobody rated are left out.
- Calculated when read and never stored; rounded to one decimal at the end.

### Consequences

- Good: readers can understand the score; changing the formula later needs no data migration.
- Good: held and removed reviews stop counting at once.
- Bad: a category rated by one person weighs as much in the overall score as one rated by fifty. The counts are in the response, so the page can show them.
- Bad: old problems that were fixed keep the score down. Review dates are shown; weighting can come later.
