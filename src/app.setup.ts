import type { INestApplication } from '@nestjs/common';
import { Logger } from 'nestjs-pino';

/** Shared with the e2e tests, so they run the app as it is deployed. */
export function configureApp(app: INestApplication): INestApplication {
	app.useLogger(app.get(Logger));
	// decisions/0007; probes stay at the root for load balancers.
	app.setGlobalPrefix('api', { exclude: ['health', 'ready'] });
	return app;
}
