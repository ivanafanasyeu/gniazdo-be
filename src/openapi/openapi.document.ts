import { createRequire } from 'node:module';

import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

// Same relative path from src/openapi (tsx) and dist/openapi (node).
const { version } = createRequire(import.meta.url)('../../package.json') as { version: string };

export const SESSION_SECURITY = 'session';
const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'options', 'head', 'trace'] as const;

/** Routes without their own requirement (see auth/public.decorator.ts) need the session cookie. */
function requireSessionByDefault(document: OpenAPIObject): void {
	for (const path of Object.values(document.paths)) {
		for (const method of METHODS) {
			const operation = path[method];
			if (operation && !operation.security?.length) {
				operation.security = [{ [SESSION_SECURITY]: [] }];
			}
		}
	}
}

/** Every documented route is rate limited (src/rate-limit/). */
function documentRateLimit(document: OpenAPIObject): void {
	for (const path of Object.values(document.paths)) {
		for (const method of METHODS) {
			const operation = path[method];
			if (!operation) continue;
			operation.responses['429'] ??= {
				description: 'TOO_MANY_REQUESTS',
				headers: {
					'Retry-After': {
						description: 'Seconds until the limit resets',
						schema: { type: 'integer' },
					},
				},
				content: {
					'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
				},
			};
		}
	}
}

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
	const config = new DocumentBuilder()
		.setTitle('gniazdo API')
		.setDescription('Internal BFF for gniazdo-fe. Errors share the `ErrorResponse` body.')
		.setVersion(version)
		// Same origin as the frontend (Astro proxy, Q15).
		.addServer('/')
		.addCookieAuth('__Host-sid', { type: 'apiKey', in: 'cookie' }, SESSION_SECURITY)
		.build();
	const document = SwaggerModule.createDocument(app, config, {
		operationIdFactory: (_controller, method) => method,
	});
	requireSessionByDefault(document);
	documentRateLimit(document);
	return document;
}

/** The spec is the frontend's contract; the deployed BFF doesn't publish it. */
export function setupOpenApi(app: INestApplication, nodeEnv: string): void {
	if (nodeEnv === 'production') return;
	SwaggerModule.setup('api/docs', app, () => createOpenApiDocument(app), {
		jsonDocumentUrl: 'api/docs-json',
	});
}
