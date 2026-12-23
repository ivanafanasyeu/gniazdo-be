import { z } from 'zod';

import { buildingRefSchema } from '../buildings/building.schemas.js';
import { SUPPORTED_COUNTRIES } from '../geocoding/supported-countries.js';

export const searchQuerySchema = z
	.string()
	.trim()
	.min(3)
	.max(200)
	// PostgreSQL text can't hold it.
	.refine((text) => !text.includes('\0'), 'Invalid character')
	.meta({ description: 'Accents are optional', example: 'zlota 44' });

/** Required: streets repeat between countries, so a missing one can't quietly mean Poland. */
export const searchCountrySchema = z.enum(SUPPORTED_COUNTRIES);

export const searchResponseSchema = z
	.object({
		items: z.array(
			z.object({
				address: z.string(),
				building: buildingRefSchema.meta({
					description: 'Without an `id` it has no reviews yet. `POST /api/reviews` takes it as is.',
				}),
				reviewCount: z.int().meta({ description: 'Published reviews' }),
			}),
		),
		incomplete: z.boolean().meta({
			description: 'The address lookup is unavailable: only buildings already in gniazdo',
		}),
	})
	.meta({ id: 'SearchResults' });
export type SearchResponse = z.infer<typeof searchResponseSchema>;
