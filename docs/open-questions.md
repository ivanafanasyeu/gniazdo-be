# gniazdo — open questions

Only questions that are still open. Settled ones live in [decisions/](decisions/); when a question here is settled, write a decision record and remove it from this file.

Numbers are stable (other docs refer to them); gaps are questions already decided.

| #   | Question                                                      | Decide before                  |
| --- | ------------------------------------------------------------- | ------------------------------ |
| 5   | MCP: what it exposes, to whom, how it authenticates           | building `/public/v1`          |
| 12  | API keys: ownership, scopes, limits, storage                  | building `/public/v1`          |
| 14  | Building score aggregation: plain average or recency-weighted | building pages                 |
| 15  | API domain: `api.` subdomain vs Astro proxy `/api`            | implementing CORS / deployment |
| 17  | Identity verification provider                                | post-MVP identity verification |
| 18  | FE client generator: openapi-typescript, orval or Hey API     | first FE API call              |
| 19  | Who links organizations to buildings and reviews              | building the review form       |
| 20  | Log storage and retention                                     | first deploy                   |
| 21  | Email provider (transactional mail)                           | first deploy                   |
| 22  | Many reviews of one building in a short time                  | after the MVP                  |
| 23  | VPS provider: OVH or Hetzner                                  | first deploy                   |

## 5. MCP

Notes so far: read-only tools over the public services (e.g. `search_building`, `get_building_summary`), authenticated with the same API keys as `/public/v1`. Context: [decisions/0007](decisions/0007-api-structure.md).

## 12. API keys

Notes so far: store only the hash plus a short visible prefix (e.g. `gz_live_ab12…`); each key belongs to an organisation, has scopes and a rate limit, can be revoked; record `last_used_at`. Current draft table: [data-model.md](data-model.md).

## 14. Score aggregation

Plain average vs weighting recent reviews higher; possibly weighting verified reviews ([decisions/0008](decisions/0008-verification.md)). Computed at read time (query / view), so it can change without migrating data.

## 15. API domain

`api.gniazdo.domain` (cookie on `.gniazdo.domain`, `SameSite=Lax`, needs CORS) vs proxy `gniazdo.domain/api` through Astro (same origin, no CORS). Leaning proxy. Either works with the reverse proxy on the app VPS ([decisions/0014](decisions/0014-hosting.md)).

## 17. Identity verification provider

Candidates: Veriff, Sumsub, iDenfy, Onfido, mojeID (PL); watch the EU Digital Identity Wallet (eIDAS 2.0). Only the outcome and provider reference are stored ([decisions/0008](decisions/0008-verification.md)).

## 18. FE client generator

openapi-typescript, orval or Hey API, generating from the BE OpenAPI spec ([architecture.md](architecture.md#connections)).

## 19. Linking organizations

Reviewer picks or enters the developer / managing company in the review form; admin confirms? Context: [data-model.md](data-model.md#organizations).

## 20. Log storage and retention

Where production logs go and how long they are kept. Starting point: Docker collects stdout on the app VPS ([decisions/0014](decisions/0014-hosting.md)), with log rotation; a log service later if needed. Logs hold no personal data by design ([compliance.md](compliance.md#logs)), but a short retention (e.g. 14–30 days) still limits risk. If a hosted service is used, it needs a DPA and EU storage.

## 21. Email provider

Sends verification (later password reset) emails through the `Mailer` interface ([architecture.md](architecture.md#authentication)). Until the first deploy everything goes to Mailpit locally. Leaning Resend; also consider Postmark, Amazon SES (EU region), Brevo. Checklist: DPA and EU data processing, deliverability for Polish mailboxes, SPF/DKIM/DMARC setup on our domain, free tier vs expected volume.

## 22. Bursts of reviews

Whether to hold or flag reviews when one building suddenly gets many (a campaign by a company, or against one), and at what number. Needs real traffic to pick a threshold. Context: [decisions/0013](decisions/0013-review-holding.md).

## 23. VPS provider

OVH or Hetzner, for both the app VPS and the Photon VPS ([decisions/0014](decisions/0014-hosting.md)). Compare: price per GB of RAM and disk (Photon needs the most; size to measure for a Poland, then EU, extract), data centre in the EU (ideally close to Poland), private networking between the two servers, snapshots and backup storage, DPA terms.
