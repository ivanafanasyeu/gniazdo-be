import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

import type { ErrorPayload } from '../errors/error-response.js';

/** A class of our own, so tests can replace it, and so a 429 carries a `code` like other errors. */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
	protected override async throwThrottlingException(): Promise<void> {
		const payload: ErrorPayload = {
			message: 'Too many requests, try again later',
			code: 'TOO_MANY_REQUESTS',
		};
		throw new HttpException(payload, HttpStatus.TOO_MANY_REQUESTS);
	}
}
