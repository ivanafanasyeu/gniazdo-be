# gniazdo — open questions

Only questions that are still open. Settled ones live in [decisions/](decisions/); when a question here is settled, write a decision record and remove it from this file.

Numbers are stable (other docs refer to them); gaps are questions already decided.

| #   | Question                                                      | Decide before                  |
| --- | ------------------------------------------------------------- | ------------------------------ |
| 5   | MCP: what it exposes, to whom, how it authenticates           | building `/public/v1`          |
| 6   | Geocoder provider: Photon vs Geoapify vs OpenCage             | implementing `/search`         |
| 12  | API keys: ownership, scopes, limits, storage                  | building `/public/v1`          |
| 14  | Building score aggregation: plain average or recency-weighted | building pages                 |
| 15  | API domain: `api.` subdomain vs Astro proxy `/api`            | implementing CORS / deployment |
| 17  | Identity verification provider                                | post-MVP identity verification |
| 18  | FE client generator: openapi-typescript, orval or Hey API     | first FE API call              |
| 19  | Who links organizations to buildings and reviews              | building the review form       |
| 20  | Log storage and retention                                     | first deploy                   |
| 21  | Email provider (transactional mail)                           | first deploy                   |

## 5. MCP

Notes so far: read-only tools over the public services (e.g. `search_building`, `get_building_summary`), authenticated with the same API keys as `/public/v1`. Context: [decisions/0007](decisions/0007-api-structure.md).

## 6. Geocoder provider

Approach decided: OSM-based, behind `GeocodingProvider` ([architecture.md](architecture.md#geocoding)).

| Option   | Type                                      | Notes                              |
| -------- | ----------------------------------------- | ---------------------------------- |
| Photon   | Public instance (fair use) or self-hosted | Autocomplete built in, lightweight |
| Geoapify | Hosted, OSM-based                         | 3k req/day free                    |
| OpenCage | Hosted                                    | Privacy-friendly, free tier        |

Investigation checklist:

- Returns OSM identifiers (`osm_type` + `osm_id`) on every result — needed for `buildings.external_id` ([data-model.md](data-model.md#buildings)).
- Quality of house-number results for PL and a few EU countries.
- Free-tier limits vs expected autocomplete volume (with debounce + DB-first search).
- For self-hosted Photon: RAM/disk for an EU extract.
- ODbL attribution requirements in the UI.

## 12. API keys

Notes so far: store only the hash plus a short visible prefix (e.g. `gz_live_ab12…`); each key belongs to an organisation, has scopes and a rate limit, can be revoked; record `last_used_at`. Current draft table: [data-model.md](data-model.md).

## 14. Score aggregation

Plain average vs weighting recent reviews higher; possibly weighting verified reviews ([decisions/0008](decisions/0008-verification.md)). Computed at read time (query / view), so it can change without migrating data.

## 15. API domain

`api.gniazdo.domain` (cookie on `.gniazdo.domain`, `SameSite=Lax`, needs CORS) vs proxy `gniazdo.domain/api` through Astro (same origin, no CORS). Leaning proxy.

## 17. Identity verification provider

Candidates: Veriff, Sumsub, iDenfy, Onfido, mojeID (PL); watch the EU Digital Identity Wallet (eIDAS 2.0). Only the outcome and provider reference are stored ([decisions/0008](decisions/0008-verification.md)).

## 18. FE client generator

openapi-typescript, orval or Hey API, generating from the BE OpenAPI spec ([architecture.md](architecture.md#connections)).

## 19. Linking organizations

Reviewer picks or enters the developer / managing company in the review form; admin confirms? Context: [data-model.md](data-model.md#organizations).

## 20. Log storage and retention

Where production logs go (stdout collected by the host, a log service) and how long they are kept. Logs hold no personal data by design ([compliance.md](compliance.md#logs)), but a short retention (e.g. 14–30 days) still limits risk. If a hosted service is used, it needs a DPA and EU storage.

## 21. Email provider

Sends verification (later password reset) emails through the `Mailer` interface ([architecture.md](architecture.md#authentication)). Until the first deploy everything goes to Mailpit locally. Leaning Resend; also consider Postmark, Amazon SES (EU region), Brevo. Checklist: DPA and EU data processing, deliverability for Polish mailboxes, SPF/DKIM/DMARC setup on our domain, free tier vs expected volume.
