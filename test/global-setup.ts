import { MikroORM } from '@mikro-orm/postgresql';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';

import { createOrmConfig } from '../src/db/orm.config.js';

export interface TestDb {
	DB_HOST: string;
	DB_PORT: number;
	DB_USER: string;
	DB_PASSWORD: string;
	DB_NAME: string;
}

declare module 'vitest' {
	export interface ProvidedContext {
		db: TestDb;
	}
}

// Same image as docker-compose.yml. A fresh container per run: no test data is ever left behind.
export default async function setup(project: TestProject) {
	const container = await new PostgreSqlContainer('imresamu/postgis:18-3.6').start();

	const db: TestDb = {
		DB_HOST: container.getHost(),
		DB_PORT: container.getPort(),
		DB_USER: container.getUsername(),
		DB_PASSWORD: container.getPassword(),
		DB_NAME: container.getDatabase(),
	};

	const config = createOrmConfig({ NODE_ENV: 'test', ...db });
	const orm = await MikroORM.init({
		...config,
		preferTs: true,
		// Don't write a schema snapshot into src/ from test runs.
		migrations: { ...config.migrations, snapshotOnMigrate: false },
	});
	try {
		await orm.migrator.up();
	} finally {
		await orm.close(true);
	}

	project.provide('db', db);

	return async () => {
		await container.stop();
	};
}
