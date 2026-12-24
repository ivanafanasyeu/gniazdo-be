# 0022 — Linking organizations: reviewers name them, an admin confirms

- **Status:** accepted
- **Date:** 2026-12-24
- **Affects:** [data-model.md](../data-model.md#organizations), [product.md](../product.md#developers-and-managing-companies), [compliance.md](../compliance.md#review-content-rules), [open-questions.md](../open-questions.md) (Q19 removed), frontend `../gniazdo-fe/docs/backend-gaps.md` (G8). Admin tools: [0023](0023-admin-tools.md)

## Context and problem

Q19: who links a review to its managing company and a building to its developer? The tables exist (`organizations`, `buildings.developer_id`, `reviews.managing_company_id`), but nothing can fill them, so the frontend hides both rows (G8). Later the platform rates the companies from review ratings, so the links must be right and one company must not be split over several names.

Forces:

- Reviewers know who manages their building. Nobody else does at our scale.
- A typed name could be a private person (a landlord), which the content rules forbid.
- The same company is written in many ways ("Dom Development S.A.", "dom development").
- A building has one developer. It changes only when the building is rebuilt or renovated by another company. The managing company changes when owners vote to replace it.

## Considered options

- **Registry lookup** (KRS): every company real and unique from the start, but KRS doesn't list every company (sole traders are in CEIDG), and each country needs its own registry.
- **Admin only**: reviewers can't name companies; an admin links them from the review text. Slow, and most reviews would stay without one.
- **Reviewers search or add, an admin confirms and merges**.

## Decision outcome

**Reviewers search or add; an admin confirms, merges and approves developers.** Built as G8, after reports (TODO.md).

**In the review form**, two optional fields:

- Both search `GET /api/organizations?query=&country=` (public, rate limited, trigram search on a normalized name).
- A name that isn't found can be typed; saving the review creates it as **unconfirmed**.
- `normalized_name`: lowercase, no diacritics, legal form removed (sp. z o.o., S.A., sp.j., spółdzielnia mieszkaniowa…). Unique per country, so the same spelling never makes a second company.

**Who sees what:**

- An **unconfirmed** organization is shown only to the author of the review that named it. Everyone else sees the review without it.
- When the admin confirms it (with a KRS, NIP or REGON number where there is one), it is shown everywhere.
- Merging moves every reference to the kept organization and deletes the other one.

**Managing company: per review**, as the model already has it (`reviews.managing_company_id`). It is who managed the building while that reviewer lived there.

**Developer: one per building, set only by the admin.**

- What a reviewer names is a **proposal**, kept on their review (`reviews.developer_id`) and never shown as the building's developer.
- `buildings.developer_id` is set when the admin approves a proposal. A later proposal that names another company (reviewers disagree, or the building was renovated by a new developer) is listed for the admin, and an approval **replaces** the building's developer. No history of developers is kept.

**Columns** to add to `organizations`: `status` (`unconfirmed` / `confirmed`), `normalized_name`, `confirmed_at`. To `reviews`: `developer_id`.

### Consequences

- Good: reviewers fill in what only they know; nothing they type is public before the admin has seen it.
- Good: the building's developer is one checked answer, not a vote.
- Bad: one admin step for every new company and every developer proposal; with a single admin that is a queue to keep short.
- Bad: no developer history. When organization ratings are built (post-MVP), reviews written before a renovation would count toward the new developer. Decide then, for example by keeping the date the developer was replaced.
- Later: fill in a confirmed company's details from the public KRS API, used by the admin, not in the form.
