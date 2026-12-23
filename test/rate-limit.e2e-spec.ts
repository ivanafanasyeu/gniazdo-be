import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { RATE_LIMITS } from '../src/rate-limit/limits.js';
import { createTestApp } from './create-app.js';

const MAIL_LIMIT = RATE_LIMITS.sendsMail.default.limit;

/** An unknown address: the answer is the same, and no mail is sent. */
const forgot = (app: INestApplication, forwardedFor?: string) => {
	const req = request(app.getHttpServer()).post('/api/auth/forgot-password');
	if (forwardedFor) req.set('X-Forwarded-For', forwardedFor);
	return req.send({ email: `nobody-${randomUUID()}@example.com` });
};

describe('Rate limits (e2e)', () => {
	describe('without trusted proxies', () => {
		let app: INestApplication;

		beforeAll(async () => {
			app = await createTestApp({ rateLimits: true });
		});

		afterAll(async () => {
			await app.close();
		});

		it('counts by the connecting address, whatever X-Forwarded-For says', async () => {
			for (let i = 0; i < MAIL_LIMIT; i++) {
				await forgot(app, `203.0.113.${i + 1}`).expect(204);
			}
			const res = await forgot(app, '198.51.100.7').expect(429);
			expect(res.body).toMatchObject({
				statusCode: 429,
				error: 'Too Many Requests',
				code: 'TOO_MANY_REQUESTS',
			});
			expect(res.body.requestId).toBeDefined();
			expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
		});

		it('counts each route on its own', async () => {
			await request(app.getHttpServer())
				.post('/api/auth/sign-in')
				.send({ email: 'nobody@example.com', password: 'whatever' })
				.expect(401);
		});
	});

	describe('behind a trusted proxy', () => {
		let app: INestApplication;

		beforeAll(async () => {
			app = await createTestApp({ rateLimits: true, env: { TRUSTED_PROXIES: ['loopback'] } });
		});

		afterAll(async () => {
			await app.close();
		});

		it('counts each forwarded visitor address on its own', async () => {
			for (let i = 0; i < MAIL_LIMIT; i++) {
				await forgot(app, '203.0.113.10').expect(204);
			}
			await forgot(app, '203.0.113.10').expect(429);
			await forgot(app, '203.0.113.20').expect(204);
		});

		it('uses the address the proxy saw, not one the visitor prepended', async () => {
			for (let i = 0; i < MAIL_LIMIT; i++) {
				await forgot(app, `10.9.9.${i}, 203.0.113.30`).expect(204);
			}
			await forgot(app, '203.0.113.30').expect(429);
		});
	});
});
