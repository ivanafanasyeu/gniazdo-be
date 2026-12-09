import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Logger } from 'nestjs-pino';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';

describe('App (e2e)', () => {
	let app: INestApplication;

	beforeAll(async () => {
		const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
		app = moduleFixture.createNestApplication({ bufferLogs: true });
		app.useLogger(app.get(Logger));
		await app.init();
	});

	afterAll(async () => {
		await app.close();
	});

	it('GET /', () => {
		return request(app.getHttpServer()).get('/').expect(200).expect('Hello World!');
	});

	it('GET /health', () => {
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
