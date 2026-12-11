import { z } from 'zod';

import { findPersonalData, PERSONAL_DATA_KINDS } from './personal-data.js';
import {
	BUILDING_SIDES,
	MAX_DESCRIPTION_LENGTH,
	MAX_FLOOR,
	RATING_KEYS,
	type RatingKey,
	RESIDENT_TYPES,
	REVIEW_STATUSES,
	type ReviewEntity,
} from './review.entity.js';

const monthSchema = z
	.string()
	.regex(/^(19|20)\d{2}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM')
	.meta({ example: '2024-03' });

/** The month it already is somewhere on Earth: a user ahead of UTC may pick their current month. */
function latestMonth(): string {
	return new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

function ratingsShape<T extends z.ZodType>(value: T) {
	return Object.fromEntries(RATING_KEYS.map((key) => [key, value])) as Record<RatingKey, T>;
}
const ratingValue = z.int().min(1).max(5);

const buildingRefSchema = z.union([
	z.object({ id: z.uuid() }).meta({ description: 'A building that is already in gniazdo' }),
	z
		.object({
			source: z.literal('osm'),
			externalId: z
				.string()
				.regex(/^[NWR]\d{1,15}$/)
				.meta({ description: 'OSM type and id', example: 'W33068248' }),
			location: z.object({
				lat: z.number().min(-90).max(90),
				lng: z.number().min(-180).max(180),
			}),
		})
		.meta({ description: 'An address suggestion. The server looks the address up itself.' }),
]);
export type BuildingRef = z.infer<typeof buildingRefSchema>;

const reviewFields = {
	residentType: z.enum(RESIDENT_TYPES),
	livedFrom: monthSchema,
	livedTo: monthSchema.nullish().meta({ description: 'Empty: still lives there' }),
	floor: z.int().min(0).max(MAX_FLOOR),
	position: z
		.array(z.enum(BUILDING_SIDES))
		.max(BUILDING_SIDES.length)
		.refine((sides) => new Set(sides).size === sides.length, 'Sides must not repeat')
		.optional()
		.meta({ description: 'Sides of the building the flat faces, if known' }),
	description: z
		.string()
		.trim()
		.max(MAX_DESCRIPTION_LENGTH)
		// PostgreSQL text can't hold it.
		.refine((text) => !text.includes('\0'), 'Invalid character')
		.nullish()
		.meta({ description: 'A review with an email or phone number in it is held' }),
	ratings: z
		.object(ratingsShape(ratingValue.nullish()))
		.refine((ratings) => RATING_KEYS.some((key) => ratings[key] != null), 'Rate at least one thing')
		.meta({ description: 'At least one' }),
};

function checkDates(
	review: { livedFrom: string; livedTo?: string | null },
	ctx: z.RefinementCtx,
): void {
	const latest = latestMonth();
	for (const key of ['livedFrom', 'livedTo'] as const) {
		const month = review[key];
		if (month && month > latest) {
			ctx.addIssue({ code: 'custom', path: [key], message: 'Must not be in the future' });
		}
	}
	if (review.livedTo && review.livedTo < review.livedFrom) {
		ctx.addIssue({ code: 'custom', path: ['livedTo'], message: 'Must not be before livedFrom' });
	}
}

export const createReviewSchema = z
	.object({ building: buildingRefSchema, ...reviewFields })
	.superRefine(checkDates)
	.meta({ id: 'CreateReviewRequest' });
export type CreateReview = z.infer<typeof createReviewSchema>;

export const updateReviewSchema = z.object(reviewFields).superRefine(checkDates).meta({
	id: 'UpdateReviewRequest',
	description: 'The whole form: a field left out is cleared. The building can’t change.',
});
export type UpdateReview = z.infer<typeof updateReviewSchema>;

export const reviewResponseSchema = z
	.object({
		id: z.uuid(),
		buildingId: z.uuid(),
		residentType: z.enum(RESIDENT_TYPES),
		livedFrom: monthSchema,
		livedTo: monthSchema.nullable().meta({ description: 'null: still lives there' }),
		floor: z.int(),
		position: z.array(z.enum(BUILDING_SIDES)).meta({ description: 'Empty: not given' }),
		description: z.string().nullable(),
		ratings: z.object(ratingsShape(ratingValue.nullable())),
		isMine: z.boolean().meta({ description: 'Written by the signed-in user' }),
		status: z
			.enum(REVIEW_STATUSES)
			.meta({ description: 'Anyone but the author only ever sees `published`' }),
		holdReasons: z
			.array(z.enum(PERSONAL_DATA_KINDS))
			.optional()
			.meta({ description: 'Why it is `held`: what to take out of the description' }),
		createdAt: z.iso.datetime(),
		updatedAt: z.iso.datetime(),
	})
	.meta({ id: 'Review' });
export type ReviewResponse = z.infer<typeof reviewResponseSchema>;

const cursorValueSchema = z.tuple([z.iso.datetime(), z.uuid()]);

/** MikroORM's own format, checked here because it would throw (a 500) on anything else. */
function isCursor(value: string): boolean {
	try {
		const decoded: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
		return cursorValueSchema.safeParse(decoded).success;
	} catch {
		return false;
	}
}

export const cursorSchema = z
	.string()
	.refine(isCursor, 'Invalid cursor')
	.optional()
	.meta({ description: '`nextCursor` of the previous page' });
export const limitSchema = z.coerce.number().int().min(1).max(50).default(20);

export const reviewPageSchema = z
	.object({
		items: z.array(reviewResponseSchema),
		nextCursor: z.string().nullable().meta({ description: 'null: last page' }),
	})
	.meta({ id: 'ReviewPage' });
export type ReviewPage = z.infer<typeof reviewPageSchema>;

/** Never the author's id: reviews are anonymous to readers. */
export function toReviewResponse(review: ReviewEntity, viewerId?: string): ReviewResponse {
	const isMine = review.user.id === viewerId;
	return {
		id: review.id,
		buildingId: review.building.id,
		residentType: review.residentType,
		livedFrom: review.livedFrom.slice(0, 7),
		livedTo: review.livedTo?.slice(0, 7) ?? null,
		floor: review.floor,
		position: review.position,
		description: review.description ?? null,
		ratings: Object.fromEntries(
			RATING_KEYS.map((key) => [key, review[key] ?? null]),
		) as ReviewResponse['ratings'],
		isMine,
		status: review.status,
		...(isMine &&
			review.status === 'held' && { holdReasons: findPersonalData(review.description) }),
		createdAt: review.createdAt.toISOString(),
		updatedAt: review.updatedAt.toISOString(),
	};
}
