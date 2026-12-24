import { Injectable } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';

export abstract class ErrorReporter {
	/** The signed-in user of the current request, by id only. */
	abstract identify(userId: string): void;
	abstract report(error: unknown, context: { requestId?: string }): void;
}

/**
 * A no-op until `instrument.ts` has started Sentry, so dev without a DSN, tests and CI send nothing.
 * Sentry gives each incoming request its own scope, so one request's user can't land on another's
 * error.
 */
@Injectable()
export class SentryErrorReporter extends ErrorReporter {
	identify(userId: string): void {
		Sentry.setUser({ id: userId });
	}

	report(error: unknown, { requestId }: { requestId?: string }): void {
		Sentry.captureException(error, requestId ? { tags: { requestId } } : undefined);
	}
}
