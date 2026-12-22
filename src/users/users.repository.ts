import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';

import type { ErrorPayload } from '../errors/error-response.js';
import { type Language, toLanguage } from './languages.js';
import { type UserEntity, UserSchema } from './user.entity.js';
import type { User } from './user.js';

function toUser(row: UserEntity): User {
	return {
		id: row.id,
		email: row.email,
		language: toLanguage(row.language),
		emailVerified: row.emailVerifiedAt != null,
		createdAt: row.createdAt,
	};
}

/**
 * The password hash stays in here: callers get a `User`, which can't carry it into a response or
 * a log. Each call runs on its own fork, so it never sees a stale identity map (auth calls it
 * outside request contexts too).
 */
@Injectable()
export class UsersRepository {
	constructor(private readonly em: EntityManager) {}

	async create(input: { email: string; passwordHash: string; language?: Language }): Promise<User> {
		const em = this.em.fork();
		const user = em.create(UserSchema, {
			email: input.email,
			passwordHash: input.passwordHash,
			...(input.language && { language: input.language }),
		});
		try {
			await em.flush();
		} catch (error) {
			if (error instanceof UniqueConstraintViolationException) {
				const payload: ErrorPayload = {
					message: 'This email address is already registered',
					code: 'EMAIL_TAKEN',
				};
				throw new ConflictException(payload);
			}
			throw error;
		}
		return toUser(user);
	}

	async findById(id: string): Promise<User | null> {
		const row = await this.em.fork().findOne(UserSchema, { id });
		return row ? toUser(row) : null;
	}

	async findCredentials(email: string): Promise<{ user: User; passwordHash: string } | null> {
		const row = await this.em.fork().findOne(UserSchema, { email }, { populate: ['passwordHash'] });
		return row ? { user: toUser(row), passwordHash: row.passwordHash } : null;
	}

	async findPasswordHash(id: string): Promise<string | null> {
		const row = await this.em.fork().findOne(UserSchema, { id }, { populate: ['passwordHash'] });
		return row?.passwordHash ?? null;
	}

	async updateLanguage(id: string, language: Language): Promise<User | null> {
		const em = this.em.fork();
		const row = await em.findOne(UserSchema, { id });
		if (!row) return null;
		row.language = language;
		await em.flush();
		return toUser(row);
	}

	async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
		await this.em.fork().nativeUpdate(UserSchema, { id }, { passwordHash, updatedAt: new Date() });
	}

	/** One conditional update: `false` when the address changed since the link was sent. */
	async markEmailVerified(id: string, email: string): Promise<boolean> {
		const now = new Date();
		const updated = await this.em
			.fork()
			.nativeUpdate(UserSchema, { id, email }, { emailVerifiedAt: now, updatedAt: now });
		return updated > 0;
	}

	/**
	 * Reviews, sessions and email tokens go with it (ON DELETE CASCADE). `false` when the account is
	 * gone or no longer has this address.
	 */
	async delete(id: string, email: string): Promise<boolean> {
		return (await this.em.fork().nativeDelete(UserSchema, { id, email })) > 0;
	}

	/** One conditional delete, so an account verified at the same moment is kept. */
	async deleteUnverifiedBefore(createdBefore: Date): Promise<number> {
		return this.em
			.fork()
			.nativeDelete(UserSchema, { emailVerifiedAt: null, createdAt: { $lt: createdBefore } });
	}
}
