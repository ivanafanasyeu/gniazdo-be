import { defineEntity, p } from '@mikro-orm/core';

import { UserSchema } from '../../users/user.entity.js';

const timestamptz = () => p.datetime().columnType('timestamptz');

/** `id` is the SHA-256 of the cookie token; the token itself is never stored. */
export const SessionSchema = defineEntity({
	name: 'Session',
	tableName: 'sessions',
	properties: {
		id: p.text().primary(),
		user: p.manyToOne(UserSchema).deleteRule('cascade').index(),
		createdAt: timestamptz(),
		expiresAt: timestamptz().index(),
		lastActiveAt: timestamptz(),
		mfa: p.text().nullable(),
		metadata: p.json<Record<string, unknown>>().nullable(),
	},
});

/** `id` is the SHA-256 of the token, which only exists in the email. */
export const EmailTokenSchema = defineEntity({
	name: 'EmailToken',
	tableName: 'email_tokens',
	properties: {
		id: p.text().primary(),
		purpose: p.text(),
		user: p.manyToOne(UserSchema).deleteRule('cascade'),
		email: p.text(),
		fingerprint: p.text().nullable(),
		createdAt: timestamptz(),
		expiresAt: timestamptz().index(),
	},
	indexes: [{ properties: ['user', 'purpose'] }],
});
