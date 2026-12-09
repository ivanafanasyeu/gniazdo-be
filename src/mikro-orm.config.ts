// Config for the MikroORM CLI (`pnpm db:*`). The app itself uses DatabaseModule.
import { existsSync } from 'node:fs';

import { envSchema } from './config/env.js';
import { createOrmConfig } from './db/orm.config.js';

if (existsSync('.env')) {
	process.loadEnvFile('.env');
}

export default createOrmConfig(envSchema.parse(process.env));
