import { Migrator } from '@mikro-orm/migrations';
import { defineConfig } from '@mikro-orm/postgresql';

import { EmailTokenSchema, SessionSchema } from '../auth/storage/auth-storage.entities.js';
import { BuildingSchema } from '../buildings/building.entity.js';
import type { Env } from '../config/env.js';
import { OrganizationSchema } from '../organizations/organization.entity.js';
import { ReportSchema } from '../reports/report.entity.js';
import { ReviewRevisionSchema, ReviewSchema } from '../reviews/review.entity.js';
import { UserSchema } from '../users/user.entity.js';

type DbEnv = Pick<Env, 'NODE_ENV' | 'DB_HOST' | 'DB_PORT' | 'DB_USER' | 'DB_PASSWORD' | 'DB_NAME'>;

/** Single source of ORM settings, shared by the Nest app, the MikroORM CLI and `migrate.ts`. */
export function createOrmConfig(env: DbEnv) {
	return defineConfig({
		host: env.DB_HOST,
		port: env.DB_PORT,
		user: env.DB_USER,
		password: env.DB_PASSWORD,
		dbName: env.DB_NAME,
		// Every entity: the CLI and migrate.ts need them, and the app doesn't auto-load (database.module.ts).
		entities: [
			UserSchema,
			SessionSchema,
			EmailTokenSchema,
			OrganizationSchema,
			BuildingSchema,
			ReviewSchema,
			ReviewRevisionSchema,
			ReportSchema,
		],
		extensions: [Migrator],
		migrations: {
			// `path` is used by plain node (dist), `pathTs` under a TS loader (CLI via tsx, vitest).
			path: 'dist/db/migrations',
			pathTs: 'src/db/migrations',
			// Schema snapshot used to diff entities in `migration:create`; one name for every DB.
			snapshotName: '.snapshot',
		},
		// SQL with `?` placeholders, never 'query-params': values include emails and password hashes.
		debug:
			env.NODE_ENV === 'development'
				? ['query', 'schema', 'discovery', 'info', 'deprecated']
				: false,
	});
}
