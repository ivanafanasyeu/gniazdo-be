import {
	AuthenticationRegistry,
	EmailVerificationHandler,
	type EmailVerificationLink,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';

import { Mailer } from '../mail/mailer.js';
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

	async send({ email, url, expiresAt }: EmailVerificationLink): Promise<void> {
		await this.mailer.send({
			to: email,
			subject: 'Confirm your email address — gniazdo',
			text: [
				'Confirm your email address to start posting reviews on gniazdo:',
				'',
				url,
				'',
				`The link works once and expires on ${expiresAt.toUTCString()}.`,
				`Accounts that aren't confirmed within ${UNVERIFIED_ACCOUNT_DAYS} days of sign-up are deleted.`,
				'If you did not create an account, ignore this email.',
			].join('\n'),
		});
	}

	markVerified(userId: string, email: string): Promise<boolean> {
		return this.users.markEmailVerified(userId, email);
	}
}
