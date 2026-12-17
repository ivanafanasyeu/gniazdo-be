import { createHash, randomBytes } from 'node:crypto';

import { SignInService } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../config/env.js';
import { Mailer } from '../mail/mailer.js';
import type { User } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';
import type { AccountDeletion } from './auth.schemas.js';
import { PostgresAuthStore } from './storage/postgres-auth.store.js';

const PURPOSE = 'account-deletion';
const LINK_TTL_MS = 60 * 60 * 1000;

const sha256 = (token: string) => createHash('sha256').update(token).digest('hex');

/** decisions/0016 */
@Injectable()
export class AccountDeletionService {
	constructor(
		private readonly store: PostgresAuthStore,
		private readonly users: UsersRepository,
		private readonly signInService: SignInService,
		private readonly mailer: Mailer,
		private readonly config: ConfigService<Env, true>,
	) {}

	async request(user: User): Promise<AccountDeletion> {
		// The address may be mistyped, and then no link could ever arrive (GDPR right to erasure).
		if (!user.emailVerified) {
			await this.erase(user.id, user.email);
			return { outcome: 'deleted' };
		}
		await this.sendLink(user);
		return { outcome: 'link-sent' };
	}

	/** `false` for an unknown, used or expired token. */
	async confirm(token: string): Promise<boolean> {
		const record = await this.store.consumeEmailToken(sha256(token), PURPOSE);
		if (!record || record.expiresAt.getTime() <= Date.now()) return false;
		return this.erase(record.userId, record.email);
	}

	private async erase(userId: string, email: string): Promise<boolean> {
		const deleted = await this.users.delete(userId, email);
		// The sessions are already gone with the user; this clears the browser's cookie.
		if (deleted) await this.signInService.signOutEverywhere(userId);
		return deleted;
	}

	private async sendLink(user: User): Promise<void> {
		const token = randomBytes(32).toString('base64url');
		const now = Date.now();
		const expiresAt = new Date(now + LINK_TTL_MS);
		await this.store.deleteUserEmailTokens(user.id, PURPOSE);
		await this.store.saveEmailToken({
			id: sha256(token),
			purpose: PURPOSE,
			userId: user.id,
			email: user.email,
			createdAt: new Date(now),
			expiresAt,
		});

		const url = new URL('/delete-account', this.config.get('WEB_APP_URL', { infer: true }));
		url.searchParams.set('token', token);
		await this.mailer.send({
			to: user.email,
			subject: 'Confirm deleting your account — gniazdo',
			text: [
				'Open this link to delete your gniazdo account and all your reviews:',
				'',
				url.href,
				'',
				`This can't be undone. The link works once and expires on ${expiresAt.toUTCString()}.`,
				'',
				'If you did not ask for this, do not open the link: your account stays as it is.',
				'Someone knows your password, so reset it with "Forgot password?" on the sign-in page.',
				'That also signs out every device and cancels this link.',
			].join('\n'),
		});
	}
}
