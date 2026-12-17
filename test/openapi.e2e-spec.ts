import { readFileSync } from 'node:fs';

import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';

import { createOpenApiDocument } from '../src/openapi/openapi.document.js';
import { serializeOpenApi } from '../src/openapi/serialize.js';
import { createTestApp } from './create-app.js';

type Operation = { operationId?: string; security?: Record<string, string[]>[]; responses: any };

function operations(document: OpenAPIObject): [string, Operation][] {
	return Object.entries(document.paths).flatMap(([path, item]) =>
		Object.entries(item).map(([method, op]): [string, Operation] => [
			`${method.toUpperCase()} ${path}`,
			op as Operation,
		]),
	);
}

describe('OpenAPI (e2e)', () => {
	let app: INestApplication;
	let document: OpenAPIObject;

	beforeAll(async () => {
		app = await createTestApp();
		document = createOpenApiDocument(app);
	});

	afterAll(async () => {
		await app.close();
	});

	it('openapi.json is up to date (run `pnpm openapi:export` after changing routes or schemas)', () => {
		expect(readFileSync('openapi.json', 'utf8')).toBe(serializeOpenApi(document));
	});

	it('is served at /api/docs-json outside production', async () => {
		const res = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
		expect(res.body.info.title).toBe('gniazdo API');
	});

	it('every operation has a unique operationId', () => {
		const ids = operations(document).map(([, op]) => op.operationId);
		expect(ids.every(Boolean)).toBe(true);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('public routes are anonymous, everything else needs the session cookie', () => {
		const security = Object.fromEntries(
			operations(document).map(([key, op]) => [key, op.security]),
		);
		expect(security['POST /api/auth/sign-in']).toEqual([{}]);
		expect(security['POST /api/auth/sign-up']).toEqual([{}]);
		expect(security['POST /api/auth/verify-email']).toEqual([{}]);
		expect(security['POST /api/me/confirm-deletion']).toEqual([{}]);
		expect(security['DELETE /api/me']).toEqual([{ session: [] }]);
		expect(security['GET /api/reviews/{id}']).toEqual([{ session: [] }, {}]);
		expect(security['POST /api/reviews']).toEqual([{ session: [] }]);
		expect(security['GET /api/me']).toEqual([{ session: [] }]);
		expect(security['DELETE /api/auth/sessions/{id}']).toEqual([{ session: [] }]);
	});

	it('paging parameters are optional', () => {
		const parameters = document.paths['/api/buildings/{id}/reviews'].get!.parameters as any[];
		expect(parameters.map((p) => [p.name, p.required, p.schema.type])).toEqual(
			expect.arrayContaining([
				['cursor', false, 'string'],
				['limit', false, 'integer'],
			]),
		);
	});

	it('leaves out probes and the hello route', () => {
		expect(Object.keys(document.paths)).not.toContain('/health');
		expect(Object.keys(document.paths)).not.toContain('/ready');
		expect(Object.keys(document.paths)).not.toContain('/api');
	});

	it('every error response uses the common ErrorResponse body', () => {
		for (const [key, op] of operations(document)) {
			for (const [status, response] of Object.entries<any>(op.responses)) {
				if (Number(status) < 400) continue;
				expect(response.content['application/json'].schema, `${key} ${status}`).toEqual({
					$ref: '#/components/schemas/ErrorResponse',
				});
			}
		}
	});
});
