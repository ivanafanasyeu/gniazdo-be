import { defineEntity, type InferEntity, p } from '@mikro-orm/core';

import { timestamps } from '../db/timestamps.js';

/** No type column: developer or managing company depends on what references it (docs/data-model.md). */
export const OrganizationSchema = defineEntity({
	name: 'Organization',
	tableName: 'organizations',
	properties: {
		id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
		name: p.text(),
		countryCode: p.character().length(2),
		// PL: KRS / NIP / REGON.
		registrationId: p.text().nullable(),
		...timestamps(),
	},
	uniques: [{ properties: ['countryCode', 'registrationId'] }],
});

export type OrganizationEntity = InferEntity<typeof OrganizationSchema>;
