import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';

import type { Env } from '../config/env.js';
import { createPinoHttpOptions } from './logger.options.js';

/** Structured logs (Pino): JSON in production and tests, pretty in development. */
@Module({
	imports: [
		PinoLoggerModule.forRootAsync({
			inject: [ConfigService],
			useFactory: (config: ConfigService<Env, true>) => ({
				pinoHttp: createPinoHttpOptions({
					NODE_ENV: config.get('NODE_ENV', { infer: true }),
					LOG_LEVEL: config.get('LOG_LEVEL', { infer: true }),
				}),
			}),
		}),
	],
})
export class LoggerModule {}
