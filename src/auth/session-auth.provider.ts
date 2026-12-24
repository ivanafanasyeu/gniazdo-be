import {
	AuthenticationRegistry,
	SessionCookieProvider,
	type SessionRecord,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

import { ErrorReporter } from '../observability/error-reporter.js';
import type { User } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';

/** Signs requests in from the session cookie. Loads the user on every request, so a deleted user is out at once. */
@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
	constructor(
		private readonly users: UsersRepository,
		private readonly logger: PinoLogger,
		private readonly errors: ErrorReporter,
		registry: AuthenticationRegistry,
	) {
		super();
		registry.registerProvider(this);
	}

	async validate(session: SessionRecord): Promise<User | null> {
		const user = await this.users.findById(session.userId);
		// The pseudonymous id only: lets a request's log lines be tied to an account.
		if (user) {
			this.logger.assign({ userId: user.id });
			this.errors.identify(user.id);
		}
		return user;
	}
}
