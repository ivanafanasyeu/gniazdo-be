import { z } from 'zod';

import { ratingsShape } from '../reviews/ratings-shape.js';

const averageSchema = z.number().min(1).max(5);

export const scoresSchema = z
	.object({
		reviewCount: z.int().meta({ description: 'Published reviews' }),
		overall: averageSchema
			.nullable()
			.meta({ description: 'Average of the category averages, 1 decimal. null: no reviews' }),
		ratings: z.object(
			ratingsShape(
				z
					.object({ average: averageSchema, count: z.int().min(1) })
					.nullable()
					.meta({ description: 'null: nobody has rated it' }),
			),
		),
	})
	.meta({ id: 'Scores' });
export type Scores = z.infer<typeof scoresSchema>;
