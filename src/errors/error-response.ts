import { z } from 'zod';

export const errorDetailSchema = z
	.object({
		/** Dot-separated, e.g. `address.city`. */
		path: z.string(),
		message: z.string(),
	})
	.meta({ id: 'ErrorDetail' });
export type ErrorDetail = z.infer<typeof errorDetailSchema>;

/**
 * Part of the API contract: the frontend branches on `code`, never on `message`, which is for
 * humans and may change.
 */
export const errorResponseSchema = z
	.object({
		statusCode: z.int().min(400).max(599),
		error: z.string(),
		message: z.string(),
		code: z
			.string()
			.optional()
			.meta({ description: 'Stable machine-readable code, e.g. `VALIDATION_FAILED`.' }),
		details: z.array(errorDetailSchema).optional(),
		requestId: z.string().optional().meta({
			description: 'Same as the `X-Request-Id` header; quote it when reporting a problem.',
		}),
	})
	.meta({ id: 'ErrorResponse' });
export type ErrorResponse = z.infer<typeof errorResponseSchema>;

/**
 * What to pass to a Nest exception to set `code` / `details`:
 * `throw new ConflictException({ message: 'Email already registered', code: 'EMAIL_TAKEN' })`.
 */
export interface ErrorPayload {
	message: string;
	code?: string;
	details?: ErrorDetail[];
}
