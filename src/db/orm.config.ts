import { Migrator } from '@mikro-orm/migrations';
import { defineConfig } from '@mikro-orm/postgresql';

import type { Env } from '../config/env.js';

type DbEnv = Pick<Env, 'NODE_ENV' | 'DB_HOST' | 'DB_PORT' | 'DB_USER' | 'DB_PASSWORD' | 'DB_NAME'>;

/** Single source of ORM settings, shared by the Nest app, the MikroORM CLI and `migrate.ts`. */
export function createOrmConfig(env: DbEnv) {
	return defineConfig({
		host: env.DB_HOST,
		port: env.DB_PORT,
		user: env.DB_USER,
		password: env.DB_PASSWORD,
		dbName: env.DB_NAME,
		// No entities yet: they come with the first feature module (registered via forFeature).
		entities: [],
		discovery: { warnWhenNoEntities: false },
		extensions: [Migrator],
		migrations: {
			// `path` is used by plain node (dist), `pathTs` under a TS loader (CLI via tsx, vitest).
			path: 'dist/db/migrations',
			pathTs: 'src/db/migrations',
			// Schema snapshot used to diff entities in `migration:create`; one name for every DB.
			snapshotName: '.snapshot',
		},
		debug: env.NODE_ENV === 'development',
	});
}
