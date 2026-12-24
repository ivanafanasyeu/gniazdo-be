import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Application } from 'express';
import { Logger } from 'nestjs-pino';

import type { Env } from './config/env.js';
import { setupOpenApi } from './openapi/openapi.document.js';

// The API answers JSON only: nothing to load, nothing to frame (decisions/0021).
const API_CSP = {
	useDefaults: false,
	directives: { 'default-src': ["'none'"], 'frame-ancestors': ["'none'"] },
};
// Swagger UI (outside production only) loads its own scripts, styles and images.
const DOCS_CSP =
	"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'";

/** Shared with the e2e tests, so they run the app as it is deployed. */
export function configureApp(app: INestApplication): INestApplication {
	app.useLogger(app.get(Logger));
	const config = app.get<ConfigService<Env, true>>(ConfigService);
	const trusted = config.get('TRUSTED_PROXIES', { infer: true });
	const express = app.getHttpAdapter().getInstance() as Application;
	express.set('trust proxy', trusted.length > 0 ? trusted : false);
	app.useSecurityHeaders({
		contentSecurityPolicy: API_CSP,
		referrerPolicy: { policy: 'no-referrer' },
	});
	// Every write from another site is refused, also on public routes (sign-up, forgot-password),
	// where the session check of @nestjs/authentication doesn't apply.
	app.enableCsrfProtection({
		trustedOrigins: [new URL(config.get('WEB_APP_URL', { infer: true })).origin],
	});
	express.use('/api/docs', (_req, res, next) => {
		res.setHeader('Content-Security-Policy', DOCS_CSP);
		next();
	});
	// decisions/0007; probes stay at the root for load balancers.
	app.setGlobalPrefix('api', { exclude: ['health', 'ready'] });
	setupOpenApi(app, config.get('NODE_ENV', { infer: true }));
	return app;
}
