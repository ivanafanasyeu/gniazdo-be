import { MikroOrmModule } from '@mikro-orm/nestjs';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../config/env.js';
import { createOrmConfig } from './orm.config.js';

@Module({
	imports: [
		MikroOrmModule.forRootAsync({
			driver: PostgreSqlDriver,
			inject: [ConfigService],
			useFactory: (config: ConfigService<Env, true>) => ({
				...createOrmConfig({
					NODE_ENV: config.get('NODE_ENV', { infer: true }),
					DB_HOST: config.get('DB_HOST', { infer: true }),
					DB_PORT: config.get('DB_PORT', { infer: true }),
					DB_USER: config.get('DB_USER', { infer: true }),
					DB_PASSWORD: config.get('DB_PASSWORD', { infer: true }),
					DB_NAME: config.get('DB_NAME', { infer: true }),
				}),
				// Entities are listed in createOrmConfig (the CLI needs them too). Loading them again
				// from forFeature() registers each twice: "Duplicate table names" at startup.
				autoLoadEntities: false,
			}),
		}),
	],
})
export class DatabaseModule {}
