import { z } from 'zod';

import { type Scores, scoresSchema } from '../scores/scores.schemas.js';
import type { BuildingWithDeveloper } from './buildings.service.js';

export const externalIdSchema = z
	.string()
	.regex(/^[NWR]\d{1,15}$/)
	.meta({ description: 'OSM type and id', example: 'W33068248' });

/** What search returns and posting a review takes, unchanged. */
export const buildingRefSchema = z.union([
	z.object({ id: z.uuid() }).meta({ description: 'A building that is already in gniazdo' }),
	z
		.object({
			source: z.literal('osm'),
			externalId: externalIdSchema,
			location: z.object({
				lat: z.number().min(-90).max(90),
				lng: z.number().min(-180).max(180),
			}),
		})
		.meta({ description: 'An address suggestion. The server looks the address up itself.' }),
]);
export type BuildingRef = z.infer<typeof buildingRefSchema>;

export const buildingLookupSchema = z
	.object({
		id: z.uuid().nullable().meta({ description: 'null: no reviews yet, so not in gniazdo' }),
		address: z.string(),
		city: z.string().nullable(),
		countryCode: z.string().length(2).meta({ description: 'ISO 3166-1 alpha-2' }),
	})
	.meta({ id: 'BuildingLookup' });
export type BuildingLookup = z.infer<typeof buildingLookupSchema>;

export const buildingResponseSchema = z
	.object({
		id: z.uuid(),
		address: z.string().meta({ description: 'Full address for display' }),
		countryCode: z.string().length(2).meta({ description: 'ISO 3166-1 alpha-2' }),
		city: z.string().nullable(),
		street: z.string().nullable(),
		houseNumber: z.string().nullable().meta({ description: 'Not always a number: `5A`, `5/7`' }),
		postalCode: z.string().nullable(),
		location: z.object({
			lat: z.number().min(-90).max(90),
			lng: z.number().min(-180).max(180),
		}),
		developer: z.object({ id: z.uuid(), name: z.string() }).nullable(),
		scores: scoresSchema,
	})
	.meta({ id: 'Building' });
export type BuildingResponse = z.infer<typeof buildingResponseSchema>;

export function toBuildingResponse(
	building: BuildingWithDeveloper,
	scores: Scores,
): BuildingResponse {
	const developer = building.developer;
	return {
		id: building.id,
		address: building.address,
		countryCode: building.countryCode,
		city: building.city ?? null,
		street: building.street ?? null,
		houseNumber: building.houseNumber ?? null,
		postalCode: building.postalCode ?? null,
		location: { lat: building.location.lat, lng: building.location.lng },
		developer: developer ? { id: developer.id, name: developer.name } : null,
		scores,
	};
}
