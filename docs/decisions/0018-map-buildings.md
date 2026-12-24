# 0018 — Map buildings: one endpoint, grid groups at every zoom

- **Status:** accepted
- **Date:** 2026-12-24
- **Affects:** [architecture.md](../architecture.md#map), [data-model.md](../data-model.md#buildings), frontend `../gniazdo-fe/docs/screens.md` (batch 6), `../gniazdo-fe/docs/backend-gaps.md` (G5)

## Context and problem

The map page ([0017](0017-map.md)) shows reviewed buildings over the base map. The frontend's proposal had two endpoints: the cities of a country with their number of reviewed buildings, for the zoomed-out view, and the buildings in the visible area, grouped where there are too many. We store a building's city only as text from the geocoder, with no position. Two towns can share a name, and the same town can be spelt differently.

## Considered options

- **City labels from our data**: group by `country_code` + `city` and place the label at the buildings' mean position. Two towns with one name merge, and a spelling difference splits one town. A second endpoint and a second cache.
- **A table of cities** with OSM ids and positions. A new dataset to load and update, only for the zoomed-out view.
- **Grid groups at every zoom**: one endpoint. Above 200 buildings in the area they are grouped on a grid whose cell follows the zoom. At country zoom the groups sit where the buildings are, and the base map prints the city names under them.

## Decision outcome

**Grid groups at every zoom**, `GET /api/map/buildings?bbox=&zoom=`. Details: [architecture.md](../architecture.md#map).

- Up to 200 reviewed buildings in the area: all of them, each with its overall score ([0015](0015-building-scores.md)) and number of published reviews.
- More: groups on a grid of 360 / 2^(zoom+2) degrees, about 64 px on screen. The area is widened to whole cells, so a slightly moved view gets the same groups. A cell with one building returns the building. A group has a count, a position and the bounds of its buildings, and never a score, so a count can't be read as one.
- The area is compared as a lat/lng rectangle (geometry), not as geography, whose edges would be great circles. An expression index on `location::geometry` serves it.
- An area much larger than a screen at its zoom (more than 64 cells per side) is refused.

### Consequences

- Good: no city data to build or keep; one query and one contract for every zoom.
- Good: counts are exact. Nothing is cut off at a limit and left to the browser to group.
- Bad: groups follow a fixed grid, so a town on a cell border shows as two groups at some zooms.
- Bad: the zoomed-out view has no city names of its own; it relies on the base map's labels.
- Measured on 2026-12-24 with 50,000 reviewed buildings spread over Poland: grouping the whole country takes about 100 ms; a city-sized area about 1 ms.
