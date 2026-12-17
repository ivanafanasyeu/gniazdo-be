import { randomUUID } from 'node:crypto';

import { EntityManager } from '@mikro-orm/postgresql';
import type { INestApplication } from '@nestjs/common';

import { UnverifiedAccountsCleanup } from '../src/users/unverified-accounts.cleanup.js';
import { UserSchema } from '../src/users/user.entity.js';
import { UsersRepository } from '../src/users/users.repository.js';
import { createTestApp } from './create-app.js';

const HOUR = 60 * 60 * 1000;
const WEEK = 7 * 24 * HOUR;

describe('Cleanup of unverified accounts (e2e)', () => {
	let app: INestApplication;
	let users: UsersRepository;

	async function account(ageMs: number, verified: boolean) {
		const { id } = await users.create({
			email: `user-${randomUUID()}@example.com`,
			passwordHash: 'x',
		});
		await app
			.get(EntityManager)
			.fork()
			.nativeUpdate(
				UserSchema,
				{ id },
				{
					createdAt: new Date(Date.now() - ageMs),
					emailVerifiedAt: verified ? new Date() : null,
				},
			);
		return id;
	}

	beforeAll(async () => {
		app = await createTestApp();
		users = app.get(UsersRepository);
	});

	afterAll(async () => {
		await app.close();
	});

	it('deletes only accounts still unverified after 7 days', async () => {
		const expired = await account(WEEK + HOUR, false);
		const recent = await account(WEEK - HOUR, false);
		const verified = await account(WEEK + HOUR, true);

		await app.get(UnverifiedAccountsCleanup).run();

		expect(await users.findById(expired)).toBeNull();
		expect(await users.findById(recent)).not.toBeNull();
		expect(await users.findById(verified)).not.toBeNull();
	});
});
