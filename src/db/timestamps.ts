import { p } from '@mikro-orm/core';

export const timestamps = () => ({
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
});
