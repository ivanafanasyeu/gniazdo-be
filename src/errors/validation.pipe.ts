import {
	BadRequestException,
	StandardSchemaValidationPipe,
	type StandardSchemaValidationPipeOptions,
} from '@nestjs/common';

import type { ErrorDetailDto, ErrorPayload } from './error-response.js';

type Issues = Parameters<NonNullable<StandardSchemaValidationPipeOptions['exceptionFactory']>>[0];
type Issue = Issues[number];

function pathOf(issue: Issue): string {
	return (issue.path ?? [])
		.map((segment) => String(typeof segment === 'object' ? segment.key : segment))
		.join('.');
}

export function validationException(issues: Issues) {
	const details: ErrorDetailDto[] = issues.map((issue) => ({
		path: pathOf(issue),
		message: issue.message,
	}));
	const payload: ErrorPayload = {
		message: 'Validation failed',
		code: 'VALIDATION_FAILED',
		details,
	};
	return new BadRequestException(payload);
}

/** Validates parameters that declare a `schema` (Zod); failures are 400 `VALIDATION_FAILED`. */
export function createValidationPipe() {
	return new StandardSchemaValidationPipe({ exceptionFactory: validationException });
}
