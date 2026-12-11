# 0012 — Photon as the geocoder

- **Status:** accepted
- **Date:** 2026-12-10
- **Affects:** [architecture.md](../architecture.md#geocoding), [compliance.md](../compliance.md), [data-model.md](../data-model.md#buildings)

## Context and problem

We need address suggestions and, when a first review adds a building, an address the client can't make up. Results must carry OSM ids, which identify a building in our database. Settles Q6.

## Considered options

- **Photon** — open source, made for autocomplete, results include OSM ids. Can be self-hosted. No lookup by id.
- **Geoapify** — hosted, looks up by OSM id, free tier; needs a key and sends our users' searches to a third party.
- **OpenCage** — hosted; results have no OSM id field.
- **Public Nominatim** — looks up by OSM id; forbids autocomplete, 1 request per second.

## Decision outcome

**Photon**, behind the `GeocodingProvider` interface.

- **Production: our own Photon server.** The app refuses to start with the public one.
- **Development: the public server `photon.komoot.io`**, with our own limits so we aren't banned: it is a shared service for occasional use, without guarantees.
- **Automated tests never call a real Photon.**
- No lookup by id, so the server asks what is at the suggestion's coordinates and takes the result with the same OSM id.

### Consequences

- Good: no API key, no per-request cost, searches stay on our servers in production.
- Bad: one more service to run and update before go-live. Its docs recommend 64 GB RAM and ~95 GB disk for the whole planet; a country or EU extract needs less (to measure).
- ODbL: the frontend must show "© OpenStreetMap contributors".
