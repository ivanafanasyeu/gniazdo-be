import { z } from 'zod';

import { languageSchema } from './languages.js';
import type { User } from './user.js';

export const userResponseSchema = z
	.object({
		id: z.uuid(),
		email: z.email(),
		language: languageSchema,
		emailVerified: z.boolean().meta({ description: 'Posting reviews needs a verified email.' }),
		createdAt: z.iso.datetime(),
	})
	.meta({ id: 'User' });
export type UserResponse = z.infer<typeof userResponseSchema>;

export function toUserResponse(user: User): UserResponse {
	return {
		id: user.id,
		email: user.email,
		language: user.language,
		emailVerified: user.emailVerified,
		createdAt: user.createdAt.toISOString(),
	};
}

export const updateMeSchema = z
	.object({ language: languageSchema.meta({ description: 'Emails and their links use it.' }) })
	.meta({ id: 'UpdateMeRequest' });
export type UpdateMe = z.infer<typeof updateMeSchema>;
