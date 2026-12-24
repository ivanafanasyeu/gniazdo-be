# gniazdo — product

## What it is

A review platform for apartment buildings — like Trustpilot, Google Reviews or Booking reviews, but for apartments and buildings.

## Goal

Help people understand a building and its area better before buying or renting an apartment.

## Who it serves

- **Individuals (primary):** people looking to buy or rent.
- **Businesses (post-MVP):** listing sites (olx, otodom, etc.) and developers, via a public API and MCP.

Scope: Poland at launch ([decisions/0020](decisions/0020-launch-countries.md)); other EU countries one at a time after that, worldwide much later.

## What gets rated

**Reviews rate lived experience only** — what only residents can know: sound isolation, temperature, neighbours, managing company, utilities, street noise as heard from the flat, transport as experienced (buses always late, heavy traffic).

**Area facts are data, not ratings** — transport stops and frequency, air quality, measured noise, nearby amenities. They are the same for everyone nearby, change over time, and users rate them badly (stale, subjective). They will be attached to the building location with a source and date, refreshed automatically. Not in the MVP; sources are listed in [ROADMAP.md](../ROADMAP.md).

Rating fields: see `reviews` in [data-model.md](data-model.md).

Each review records who wrote it (tenant or owner) and when they lived there, so readers can judge how current and relevant it is.

## Developers and managing companies

- Shown on buildings and reviews in the MVP; optional to fill in. Reviewers name them; a name is public once an admin confirms it, and a building's developer is set by the admin from reviewers' proposals ([decisions/0022](decisions/0022-linking-organizations.md)).
- Their ratings are **calculated from building review ratings** (managing company rating → the company that managed the building at that time; build-quality ratings → the developer). No separate company reviews — Google reviews cover that.
- **Out of scope:** utility, heating, water, internet and electricity providers — other sites already rate them, and residents usually can't choose them anyway. The `utilities_services` rating stays: it rates the building's experience, not a provider.

## Trust

- MVP: a verified email is required to post.
- Post-MVP: optional identity and residence verification badges ([decisions/0008](decisions/0008-verification.md)).
- Content rules and moderation: [compliance.md](compliance.md).
