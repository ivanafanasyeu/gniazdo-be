/** One invalid field of a request (`path` is dot-separated, e.g. `address.city`). */
export class ErrorDetailDto {
	path: string;
	message: string;
}

/**
 * The body of every error response. Part of the API contract: the frontend branches on `code`,
 * never on `message`, which is for humans and may change.
 */
export class ErrorResponseDto {
	/** HTTP status code, repeated for clients that only see the body. */
	statusCode: number;
	/** HTTP status text, e.g. `Not Found`. */
	error: string;
	message: string;
	/** Stable machine-readable code, e.g. `VALIDATION_FAILED`, `EMAIL_TAKEN`. */
	code?: string;
	/** Per-field problems, for validation errors. */
	details?: ErrorDetailDto[];
	/** Same as the `X-Request-Id` response header; quote it when reporting a problem. */
	requestId?: string;
}

/**
 * What to pass to a Nest exception to set `code` / `details`:
 * `throw new ConflictException({ message: 'Email already registered', code: 'EMAIL_TAKEN' })`.
 */
export interface ErrorPayload {
	message: string;
	code?: string;
	details?: ErrorDetailDto[];
}
