import { z } from 'zod';

import type { User } from './user.js';

export const userResponseSchema = z
	.object({
		id: z.uuid(),
		email: z.email(),
		language: z.string(),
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
