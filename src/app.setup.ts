import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Logger } from 'nestjs-pino';

import type { Env } from './config/env.js';
import { setupOpenApi } from './openapi/openapi.document.js';

/** Shared with the e2e tests, so they run the app as it is deployed. */
export function configureApp(app: INestApplication): INestApplication {
	app.useLogger(app.get(Logger));
	// decisions/0007; probes stay at the root for load balancers.
	app.setGlobalPrefix('api', { exclude: ['health', 'ready'] });
	setupOpenApi(
		app,
		app.get<ConfigService<Env, true>>(ConfigService).get('NODE_ENV', { infer: true }),
	);
	return app;
}
