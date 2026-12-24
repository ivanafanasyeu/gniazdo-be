import { z } from 'zod';

import { cellSize, MAX_CELLS_PER_SIDE } from './map-grid.js';

const locationSchema = z.object({
	lat: z.number().min(-90).max(90),
	lng: z.number().min(-180).max(180),
});

export const bboxSchema = z
	.string()
	.transform((value, ctx) => {
		const parts = value.split(',').map((part) => (part.trim() === '' ? Number.NaN : Number(part)));
		if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
			ctx.addIssue({ code: 'custom', message: 'Expected west,south,east,north' });
			return z.NEVER;
		}
		const [west, south, east, north] = parts;
		return { west, south, east, north };
	})
	.pipe(
		z
			.object({
				west: z.number().min(-180).max(180),
				south: z.number().min(-90).max(90),
				east: z.number().min(-180).max(180),
				north: z.number().min(-90).max(90),
			})
			// The EU never crosses the antimeridian, so west < east always holds for a real view.
			.refine(
				(b) => b.west < b.east && b.south < b.north,
				'Expected west < east and south < north',
			),
	)
	.meta({
		description: 'west,south,east,north in degrees, as MapLibre `getBounds().toArray().flat()`',
		example: '20.85,52.10,21.27,52.37',
	});

export const zoomSchema = z
	.string()
	// Not z.coerce: it reads an empty value as 0.
	.regex(/^\d{1,2}$/, 'Expected a whole zoom from 0 to 22')
	.transform(Number)
	.pipe(z.int().max(22))
	.meta({ description: "The map's zoom, rounded down", example: 12 });

export type MapQuery = { bbox: z.output<typeof bboxSchema>; zoom: number };

/** A box far bigger than the screen at its zoom would ask for thousands of groups. */
export function checkBboxSize({ bbox, zoom }: MapQuery): boolean {
	const limit = cellSize(zoom) * MAX_CELLS_PER_SIDE;
	return bbox.east - bbox.west <= limit && bbox.north - bbox.south <= limit;
}

export const mapBuildingSchema = z
	.object({
		type: z.literal('building'),
		id: z.uuid(),
		location: locationSchema,
		address: z.string(),
		score: z.number().min(1).max(5).meta({
			description: "The building's overall score, as `Scores.overall`, 1 decimal",
		}),
		reviewCount: z.int().min(1).meta({ description: 'Published reviews' }),
	})
	.meta({ id: 'MapBuilding' });
export type MapBuilding = z.infer<typeof mapBuildingSchema>;

export const mapGroupSchema = z
	.object({
		type: z.literal('group'),
		location: locationSchema.meta({ description: 'Mean position of its buildings' }),
		count: z.int().min(2).meta({ description: 'Reviewed buildings in the group' }),
		bounds: z
			.tuple([z.number(), z.number(), z.number(), z.number()])
			.meta({ description: 'west, south, east, north of its buildings, for zooming to them' }),
	})
	.meta({ id: 'MapGroup', description: 'Never has a score, so a count is not read as one' });
export type MapGroup = z.infer<typeof mapGroupSchema>;

export const mapBuildingsSchema = z
	.object({
		items: z.array(z.discriminatedUnion('type', [mapBuildingSchema, mapGroupSchema])),
	})
	.meta({ id: 'MapBuildings' });
export type MapBuildings = z.infer<typeof mapBuildingsSchema>;
