import { defineEntity, type InferEntity, p } from '@mikro-orm/core';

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
		createdAt: p
			.datetime()
			.columnType('timestamptz')
			.defaultRaw('now()')
			.onCreate(() => new Date()),
		updatedAt: p
			.datetime()
			.columnType('timestamptz')
			.defaultRaw('now()')
			.onCreate(() => new Date())
			.onUpdate(() => new Date()),
	},
});

export type UserEntity = InferEntity<typeof UserSchema>;
