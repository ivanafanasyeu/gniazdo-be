/**
 * Applies pending migrations and exits. Run as a release step (compose `migrate` service),
 * never from the app on boot. Compiled to dist/db/migrate.js, so the prod image needs no CLI.
 */
import { MikroORM } from '@mikro-orm/postgresql';

import { envSchema } from '../config/env.js';
import { createOrmConfig } from './orm.config.js';

const orm = await MikroORM.init(createOrmConfig(envSchema.parse(process.env)));
try {
	const applied = await orm.migrator.up();
	console.log(`Applied ${applied.length} migration(s)`);
} finally {
	await orm.close(true);
}
