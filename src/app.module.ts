import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { BuildingsModule } from './buildings/buildings.module.js';
import { envSchema } from './config/env.js';
import { DatabaseModule } from './db/database.module.js';
import { ErrorsModule } from './errors/errors.module.js';
import { HealthModule } from './health/health.module.js';
import { LoggerModule } from './logger/logger.module.js';
import { MapModule } from './map/map.module.js';
import { RateLimitModule } from './rate-limit/rate-limit.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { SearchModule } from './search/search.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
	imports: [
		ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
		ScheduleModule.forRoot(),
		LoggerModule,
		ErrorsModule,
		RateLimitModule,
		DatabaseModule,
		HealthModule,
		UsersModule,
		AuthModule,
		BuildingsModule,
		ReviewsModule,
		ReportsModule,
		SearchModule,
		MapModule,
	],
	controllers: [AppController],
	providers: [AppService],
})
export class AppModule {}
