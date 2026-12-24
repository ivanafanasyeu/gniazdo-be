import { defineEntity, type InferEntity, p } from '@mikro-orm/core';

import { BuildingSchema } from '../buildings/building.entity.js';
import { timestamps } from '../db/timestamps.js';
import { OrganizationSchema } from '../organizations/organization.entity.js';
import { UserSchema } from '../users/user.entity.js';

export const BUILDING_SIDES = ['n', 's', 'e', 'w'] as const;
export const RESIDENT_TYPES = ['tenant', 'owner'] as const;
export const REVIEW_STATUSES = ['published', 'held', 'removed'] as const;

export const MAX_FLOOR = 100;
export const MAX_DESCRIPTION_LENGTH = 3000;

const rating = (column: string) =>
	p.smallint().fieldName(column).nullable().check(`${column} between 1 and 5`);

const ratings = {
	noiseOutside: rating('noise_outside'),
	noiseInside: rating('noise_inside'),
	comfort: rating('comfort'),
	payments: rating('payments'),
	utilitiesServices: rating('utilities_services'),
	managingCompany: rating('managing_company'),
	parking: rating('parking'),
	neighbours: rating('neighbours'),
	facilities: rating('facilities'),
	temperature: rating('temperature'),
	transport: rating('transport'),
};
export type RatingKey = keyof typeof ratings;
export const RATING_KEYS = Object.keys(ratings) as RatingKey[];

/** Why each column exists: docs/data-model.md#reviews. */
export const ReviewSchema = defineEntity({
	name: 'Review',
	tableName: 'reviews',
	properties: {
		id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
		user: p.manyToOne(UserSchema).deleteRule('cascade'),
		building: p.manyToOne(BuildingSchema).deleteRule('no action'),
		status: p.enum(REVIEW_STATUSES).nativeEnumName('review_status').default('published'),
		// Not in the API until G8 (decisions/0022). `managingCompany` is the rating.
		managedBy: p
			.manyToOne(OrganizationSchema)
			.fieldName('managing_company_id')
			.nullable()
			.deleteRule('no action'),
		residentType: p.enum(RESIDENT_TYPES).nativeEnumName('resident_type'),
		// Month precision: always day 1.
		livedFrom: p.date(),
		// NULL = still lives there.
		livedTo: p.date().nullable(),
		floor: p.integer(),
		// Empty = not given.
		position: p.enum(BUILDING_SIDES).array().nativeEnumName('building_side'),
		description: p.text().nullable(),
		...ratings,
		...timestamps(),
	},
	uniques: [{ properties: ['user', 'building'] }],
	indexes: [{ name: 'idx_reviews_building_created', properties: ['building', 'createdAt', 'id'] }],
	checks: [
		{ name: 'reviews_lived_from_check', expression: 'extract(day from lived_from) = 1' },
		{
			name: 'reviews_lived_to_check',
			expression: 'lived_to is null or (extract(day from lived_to) = 1 and lived_to >= lived_from)',
		},
		{ name: 'reviews_floor_check', expression: `floor between 0 and ${MAX_FLOOR}` },
		{ name: 'reviews_position_check', expression: 'cardinality(position) <= 4' },
		{
			name: 'reviews_description_check',
			expression: `char_length(description) <= ${MAX_DESCRIPTION_LENGTH}`,
		},
		{
			name: 'reviews_any_rating_check',
			expression:
				'num_nonnulls(noise_outside, noise_inside, comfort, payments, utilities_services, managing_company, parking, neighbours, facilities, temperature, transport) > 0',
		},
	],
});

export type ReviewEntity = InferEntity<typeof ReviewSchema>;

export const ReviewRevisionSchema = defineEntity({
	name: 'ReviewRevision',
	tableName: 'review_revisions',
	properties: {
		id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
		review: p.manyToOne(ReviewSchema).deleteRule('cascade'),
		snapshot: p.json<Record<string, unknown>>(),
		createdAt: p
			.datetime()
			.columnType('timestamptz')
			.defaultRaw('now()')
			.onCreate(() => new Date()),
	},
	indexes: [{ name: 'idx_review_revisions_review', properties: ['review', 'createdAt'] }],
});
