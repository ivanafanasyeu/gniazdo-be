import {
	AuthenticationRegistry,
	EmailVerificationHandler,
	type EmailVerificationLink,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';

import { localizeLink } from '../mail/localized-link.js';
import { Mailer } from '../mail/mailer.js';
import { verifyEmailMessage } from '../mail/messages/verify-email.js';
import { UNVERIFIED_ACCOUNT_DAYS } from '../users/unverified-accounts.cleanup.js';
import { UsersRepository } from '../users/users.repository.js';

@Injectable()
export class EmailVerification extends EmailVerificationHandler {
	constructor(
		private readonly mailer: Mailer,
		private readonly users: UsersRepository,
		registry: AuthenticationRegistry,
	) {
		super();
		registry.registerHandler('emailVerification', this);
	}

	async send({ userId, email, url, expiresAt }: EmailVerificationLink): Promise<void> {
		const language = (await this.users.findById(userId))?.language ?? 'en';
		await this.mailer.send({
			to: email,
			...verifyEmailMessage(language, {
				url: localizeLink(url, language),
				expiresAt,
				unverifiedAccountDays: UNVERIFIED_ACCOUNT_DAYS,
			}),
		});
	}

	markVerified(userId: string, email: string): Promise<boolean> {
		return this.users.markEmailVerified(userId, email);
	}
}
