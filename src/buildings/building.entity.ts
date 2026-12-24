import { defineEntity, type InferEntity, p } from '@mikro-orm/core';

import { GeographyPointType } from '../db/geography-point.type.js';
import { timestamps } from '../db/timestamps.js';
import { OrganizationSchema } from '../organizations/organization.entity.js';

export const BuildingSchema = defineEntity({
	name: 'Building',
	tableName: 'buildings',
	properties: {
		id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
		// Geocoder reference, e.g. 'osm' / 'W123456'. Not the key: OSM ids change (docs/data-model.md).
		source: p.text(),
		externalId: p.text(),
		location: p.type(GeographyPointType),
		countryCode: p.character().length(2).index('idx_buildings_country'),
		city: p.text().nullable(),
		street: p.text().nullable(),
		// Text: "5A", "5/7".
		houseNumber: p.text().nullable(),
		postalCode: p.string().length(10).nullable(),
		address: p.text(),
		addressSearch: p
			.text()
			// The function comes from Migration20261215145438_address_search.
			.generated(`(search_text(address)) stored`)
			.nullable()
			.hidden()
			.lazy(),
		developer: p.manyToOne(OrganizationSchema).nullable().deleteRule('no action'),
		...timestamps(),
	},
	uniques: [{ properties: ['source', 'externalId'] }],
	indexes: [
		{
			name: 'idx_buildings_address_search',
			expression:
				'create index "idx_buildings_address_search" on "buildings" using gin ("address_search" gin_trgm_ops)',
		},
		{ name: 'idx_buildings_location', properties: ['location'], type: 'gist' },
		// The map compares boxes as geometry (src/map/map.service.ts).
		{
			name: 'idx_buildings_location_geom',
			expression:
				'create index "idx_buildings_location_geom" on "buildings" using gist (("location"::geometry))',
		},
	],
});

export type BuildingEntity = InferEntity<typeof BuildingSchema>;
