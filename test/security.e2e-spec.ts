import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { createTestApp } from './create-app.js';

const signUp = () => ({
	email: `user-${randomUUID()}@example.com`,
	password: 'correct horse battery',
});

describe('Security (e2e)', () => {
	let app: INestApplication;
	const http = () => request(app.getHttpServer());

	beforeAll(async () => {
		app = await createTestApp();
	});

	afterAll(async () => {
		await app.close();
	});

	describe('headers', () => {
		it.each(['/health', '/api/nope'])('are set on %s, also on errors', async (path) => {
			const res = await http().get(path);
			expect(res.headers['content-security-policy']).toBe(
				"default-src 'none';frame-ancestors 'none'",
			);
			expect(res.headers['x-content-type-options']).toBe('nosniff');
			expect(res.headers['referrer-policy']).toBe('no-referrer');
			expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
			expect(res.headers['x-powered-by']).toBeUndefined();
		});

		it('Swagger UI gets the policy it needs to load', async () => {
			const res = await http().get('/api/docs/').expect(200);
			expect(res.headers['content-security-policy']).toContain("script-src 'self'");
		});
	});

	describe('writes from another site', () => {
		it('are refused when the browser says cross-site, also on public routes', async () => {
			const res = await http()
				.post('/api/auth/sign-up')
				.set('Sec-Fetch-Site', 'cross-site')
				.set('Origin', 'https://evil.example')
				.send(signUp())
				.expect(403);
			expect(res.body).toMatchObject({ statusCode: 403, error: 'Forbidden' });
			// Refused before any middleware, the request logger included: no request id.
			expect(res.body.requestId).toBeUndefined();
		});

		it('are refused by Origin when there is no Sec-Fetch-Site (plain http)', async () => {
			await http()
				.post('/api/auth/forgot-password')
				.set('Origin', 'https://evil.example')
				.send({ email: 'a@example.com' })
				.expect(403);
		});

		it('pass from the same origin, from the web app and from non-browser clients', async () => {
			await http()
				.post('/api/auth/sign-up')
				.set('Sec-Fetch-Site', 'same-origin')
				.send(signUp())
				.expect(201);
			await http()
				.post('/api/auth/sign-up')
				.set('Origin', 'http://localhost:4321')
				.send(signUp())
				.expect(201);
			await http().post('/api/auth/sign-up').send(signUp()).expect(201);
		});

		it('reads are never refused', async () => {
			await http()
				.get('/api/search?q=Testowa&country=PL')
				.set('Sec-Fetch-Site', 'cross-site')
				.expect(200);
		});
	});
});
