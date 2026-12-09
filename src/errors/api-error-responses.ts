import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

import { errorResponseSchema } from './error-response.js';

/** `@ApiErrorResponses({ 401: 'Not signed in', 409: 'EMAIL_TAKEN' })`: documents error statuses with the common body. */
export function ApiErrorResponses(responses: Record<number, string>) {
	return applyDecorators(
		...Object.entries(responses).map(([status, description]) =>
			ApiResponse({ status: Number(status), description, standardSchema: errorResponseSchema }),
		),
	);
}
