import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module.js';
import type { Env } from './config/env.js';

async function bootstrap() {
	// Startup logs wait for Pino instead of going through Nest's console logger.
	const app = await NestFactory.create(AppModule, { bufferLogs: true });
	app.useLogger(app.get(Logger));
	app.enableShutdownHooks();

	const config = app.get<ConfigService<Env, true>>(ConfigService);
	await app.listen(config.get('PORT', { infer: true }), config.get('HOST', { infer: true }));
}
await bootstrap();
