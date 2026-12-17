import {
	AuthenticationRegistry,
	type PasswordResetAccount,
	PasswordResetHandler,
	type PasswordResetLink,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';

import { Mailer } from '../mail/mailer.js';
import { UsersRepository } from '../users/users.repository.js';
import { PostgresAuthStore } from './storage/postgres-auth.store.js';

@Injectable()
export class PasswordReset extends PasswordResetHandler {
	constructor(
		private readonly mailer: Mailer,
		private readonly users: UsersRepository,
		private readonly store: PostgresAuthStore,
		registry: AuthenticationRegistry,
	) {
		super();
		registry.registerHandler('passwordReset', this);
	}

	async findUser(email: string): Promise<PasswordResetAccount | null> {
		const found = await this.users.findCredentials(email);
		if (!found) return null;
		return { id: found.user.id, email: found.user.email, passwordHash: found.passwordHash };
	}

	async send({ email, url, expiresAt }: PasswordResetLink): Promise<void> {
		await this.mailer.send({
			to: email,
			subject: 'Reset your password — gniazdo',
			text: [
				'Open this link to choose a new password for your gniazdo account:',
				'',
				url,
				'',
				`The link works once and expires on ${expiresAt.toUTCString()}.`,
				'A new password signs you out on every device.',
				'',
				'If you did not ask for this, ignore this email: your password stays as it is.',
			].join('\n'),
		});
	}

	async updatePassword(userId: string, passwordHash: string): Promise<void> {
		// Whoever knew the old password may have asked for deletion. Cancelled first, so a failure
		// can't leave the new password in place with that link still working.
		await this.store.deleteUserEmailTokens(userId, 'account-deletion');
		await this.users.updatePasswordHash(userId, passwordHash);
	}
}
