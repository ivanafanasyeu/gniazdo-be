import { defineEntity, type InferEntity, p } from '@mikro-orm/core';

import { timestamps } from '../db/timestamps.js';

export const UserSchema = defineEntity({
	name: 'User',
	tableName: 'users',
	properties: {
		id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
		email: p.text().unique(),
		// Never leaves UsersRepository (see findCredentials).
		passwordHash: p.text().hidden().lazy(),
		language: p.string().length(5).default('en'),
		// NULL = not verified; required to post (decisions/0008).
		emailVerifiedAt: p.datetime().columnType('timestamptz').nullable(),
		...timestamps(),
	},
});

export type UserEntity = InferEntity<typeof UserSchema>;
