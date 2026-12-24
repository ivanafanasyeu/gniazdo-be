# 0020 — Launch with Poland only

- **Status:** accepted
- **Date:** 2026-12-24
- **Affects:** [product.md](../product.md), README, [0012](0012-geocoder.md) and [0017](0017-map.md) (size of the Photon server and the map file), `src/geocoding/supported-countries.ts`, frontend `../gniazdo-fe/docs/design.md#map`

## Context and problem

The product said "several EU countries at launch (probably Poland, Germany, Spain and Portugal)", and [0017](0017-map.md) sized the map for them. The launch countries decide how big the Photon server and the map file are, which translations and address formats must work on day one, and which laws and content rules apply. There is no hosting budget yet, so every gigabyte counts.

## Considered options

- **Poland only**: the market the domain notes describe (developers, managing companies, homeowners' associations, cooperatives), the country used in development, and the smallest servers: the map is 4.1 GB at zoom 15 (measured for 0017).
- **Poland and neighbours** (for example Czechia, Slovakia, Lithuania): a larger audience, but several times the Photon data and map, and their own domain rules to check.
- **Poland, Germany, Spain and Portugal**, as planned: the largest audience and tens of gigabytes of map, before anything is proven in one country.

## Decision outcome

**Poland only.** `SUPPORTED_COUNTRIES` stays `['PL']`, the Photon server holds a Poland extract and the map file is Poland's.

Another country is added on its own later, each time with: its bounding box (`photon.geocoder.ts`), Photon data, a map cut, a check of the domain notes in CONTEXT.md (who builds and runs buildings there) and of compliance.md (local law). The data model already has `country_code` everywhere, so no schema change is needed.

### Consequences

- Good: the smallest Photon server and map file, so the cheapest first deploy (Q23).
- Good: one market's companies and rules to get right first.
- Bad: visitors from elsewhere can't search or review until their country is added. The site's languages (en, pl, uk, be) stay, as they serve people living in Poland.
- The frontend's design.md still describes the four-country plan; it is told to update it.
