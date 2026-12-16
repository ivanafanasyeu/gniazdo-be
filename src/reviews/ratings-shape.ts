import type { z } from 'zod';

import { RATING_KEYS, type RatingKey } from './review.entity.js';

export function ratingsShape<T extends z.ZodType>(value: T) {
	return Object.fromEntries(RATING_KEYS.map((key) => [key, value])) as Record<RatingKey, T>;
}
