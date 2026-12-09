import { randomUUID } from 'node:crypto';

import { EntityManager } from '@mikro-orm/postgresql';
import type {
	AuthenticationStorage,
	EmailTokenRecord,
	SessionRecord,
} from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import type { INestApplication } from '@nestjs/common';

import { PostgresAuthStore } from '../src/auth/storage/postgres-auth.store.js';
import { UsersRepository } from '../src/users/users.repository.js';
import { createTestApp } from './create-app.js';

const MAX_PENDING = 5;

let app: INestApplication;

/**
 * The contract uses made-up user ids (`user-<uuid>`); our tables reference real users. This
 * wrapper creates a user per made-up id and translates ids on the way in and out.
 */
function withRealUsers(store: PostgresAuthStore, users: UsersRepository) {
	const toReal = new Map<string, Promise<string>>();
	const toFake = new Map<string, string>();
	const real = (fake: string) => {
		let id = toReal.get(fake);
		if (!id) {
			id = users
				.create({ email: `contract-${randomUUID()}@example.com`, passwordHash: 'x' })
				.then((u) => {
					toFake.set(u.id, fake);
					return u.id;
				});
			toReal.set(fake, id);
		}
		return id;
	};
	const fake = <T extends { userId: string }>(r: T): T => ({
		...r,
		userId: toFake.get(r.userId) ?? r.userId,
	});
	const out = <T extends { userId: string }>(r: T | undefined) => (r ? fake(r) : undefined);

	return {
		getSession: async (id: string) => out(await store.getSession(id)),
		createSession: async (r: SessionRecord) =>
			store.createSession({ ...r, userId: await real(r.userId) }),
		touchSession: (id: string, at: Date) => store.touchSession(id, at),
		deleteSession: (id: string) => store.deleteSession(id),
		listUserSessions: async (userId: string) =>
			(await store.listUserSessions(await real(userId))).map(fake),
		deleteUserSessions: async (userId: string) => store.deleteUserSessions(await real(userId)),
		saveEmailToken: async (r: EmailTokenRecord) =>
			store.saveEmailToken({ ...r, userId: await real(r.userId) }),
		consumeEmailToken: async (id: string, purpose: EmailTokenRecord['purpose']) =>
			out(await store.consumeEmailToken(id, purpose)),
		deleteUserEmailTokens: async (userId: string, purpose: EmailTokenRecord['purpose']) =>
			store.deleteUserEmailTokens(await real(userId), purpose),
	};
}

const cases = authenticationStoreContract(
	async () => {
		const em = app.get(EntityManager);
		// The maxPending cases need an empty table.
		await em.getConnection().execute('truncate email_tokens');
		const noRegistry = { registerSource() {} } as unknown as AuthenticationStorage;
		const store = new PostgresAuthStore(em, noRegistry);
		store.maxEmailTokens = MAX_PENDING;
		const wrapped = withRealUsers(store, app.get(UsersRepository));
		return { sessions: wrapped, emailTokens: wrapped };
	},
	{ contracts: ['sessions', 'emailTokens'], concurrent: true, maxPending: MAX_PENDING },
);

describe('PostgresAuthStore contract (e2e)', () => {
	beforeAll(async () => {
		app = await createTestApp();
	});

	afterAll(async () => {
		await app.close();
	});

	for (const c of cases) {
		it(c.name, () => c.run());
	}
});
