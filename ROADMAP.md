# Legal (before go-live with real users)

- Go-live checklist in docs/compliance.md (reports, statement of reasons, admin tool, `/documents`, contact point)

# Optimisation (based on metrics)

- rate limiting (sign-in, sign-up, verification resend, forgot password and account deletion can't wait: before go-live, docs/compliance.md; notes in TODO.md, G13)
- cache

# Later (post-MVP)

- Refuse common and leaked passwords, with their own error code (e.g. a hashed list from SecLists)
- Area data layer (docs/product.md#what-gets-rated): `building_area_metrics` (source, measured_at, values), refreshed by a scheduled job. Sources:
  - Transport stops, amenities: OSM
  - Transport frequency: GTFS feeds via Mobility Database / Transitland
  - Air quality: EEA, Copernicus CAMS, GIOŚ (PL), OpenAQ
  - Noise: EU Environmental Noise Directive maps via EEA
  - Commute time: on demand for a user-entered destination (e.g. OpenTripPlanner)
- Organization ratings calculated from review ratings (docs/product.md#developers-and-managing-companies)
- Identity verification (3rd-party provider) and residence verification (manual, no document kept) — docs/decisions/0008-verification.md
- Public API `/public/v1`, API keys, MCP server — docs/decisions/0007-api-structure.md
