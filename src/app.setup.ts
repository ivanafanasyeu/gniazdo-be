import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Application } from 'express';
import { Logger } from 'nestjs-pino';

import type { Env } from './config/env.js';
import { setupOpenApi } from './openapi/openapi.document.js';

/** Shared with the e2e tests, so they run the app as it is deployed. */
export function configureApp(app: INestApplication): INestApplication {
	app.useLogger(app.get(Logger));
	const config = app.get<ConfigService<Env, true>>(ConfigService);
	const trusted = config.get('TRUSTED_PROXIES', { infer: true });
	const express = app.getHttpAdapter().getInstance() as Application;
	express.set('trust proxy', trusted.length > 0 ? trusted : false);
	// decisions/0007; probes stay at the root for load balancers.
	app.setGlobalPrefix('api', { exclude: ['health', 'ready'] });
	setupOpenApi(app, config.get('NODE_ENV', { infer: true }));
	return app;
}
