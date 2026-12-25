import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { envSchema } from '../config/env.js';
import { DatabaseModule } from '../db/database.module.js';
import { ReportsModule } from '../reports/reports.module.js';

/** Only what the commands need: no HTTP server, rate limits or scheduled jobs (decisions/0023). */
@Module({
	imports: [
		ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
		DatabaseModule,
		ReportsModule,
	],
})
export class AdminModule {}
