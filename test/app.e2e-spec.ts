import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { createTestApp } from './create-app.js';

describe('App (e2e)', () => {
	let app: INestApplication;

	beforeAll(async () => {
		app = await createTestApp();
	});

	afterAll(async () => {
		await app.close();
	});

	it('GET /api', () => {
		return request(app.getHttpServer()).get('/api').expect(200).expect('Hello World!');
	});

	it('GET /health stays at the root', () => {
		return request(app.getHttpServer()).get('/health').expect(200).expect({
			status: 'ok',
			info: {},
			error: {},
			details: {},
		});
	});

	it('GET /ready checks the database', async () => {
		const res = await request(app.getHttpServer()).get('/ready').expect(200);
		expect(res.body.details).toEqual({ database: { status: 'up' } });
	});
});
