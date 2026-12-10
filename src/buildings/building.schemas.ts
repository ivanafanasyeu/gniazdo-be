import { z } from 'zod';

import type { BuildingWithDeveloper } from './buildings.service.js';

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
	})
	.meta({ id: 'Building' });
export type BuildingResponse = z.infer<typeof buildingResponseSchema>;

export function toBuildingResponse(building: BuildingWithDeveloper): BuildingResponse {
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
	};
}
