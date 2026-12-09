import {
	Body,
	ConflictException,
	Controller,
	Get,
	HttpCode,
	type INestApplication,
	Post,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Logger } from 'nestjs-pino';
import request from 'supertest';
import { z } from 'zod';

import { AppModule } from '../src/app.module.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const thingSchema = z.object({ name: z.string().min(1), address: z.object({ city: z.string() }) });

@Controller('test-errors')
class ErrorsTestController {
	@Get('boom')
	boom() {
		throw new Error('db password is hunter2');
	}

	@Get('conflict')
	conflict() {
		throw new ConflictException({ message: 'Email already registered', code: 'EMAIL_TAKEN' });
	}

	@Post('things')
	@HttpCode(200)
	create(@Body({ schema: thingSchema }) body: z.infer<typeof thingSchema>) {
		return body;
	}
}

describe('Error responses (e2e)', () => {
	let app: INestApplication;

	beforeAll(async () => {
		const moduleFixture = await Test.createTestingModule({
			imports: [AppModule],
			controllers: [ErrorsTestController],
		}).compile();
		app = moduleFixture.createNestApplication({ bufferLogs: true });
		app.useLogger(app.get(Logger));
		await app.init();
	});

	afterAll(async () => {
		await app.close();
	});

	it('unknown route: 404 in the common shape, with the request id', async () => {
		const res = await request(app.getHttpServer()).get('/nope').expect(404);
		expect(res.body).toEqual({
			statusCode: 404,
			error: 'Not Found',
			message: 'Cannot GET /nope',
			requestId: res.headers['x-request-id'],
		});
		expect(res.body.requestId).toMatch(UUID);
	});

	it('unexpected error: bare 500 without internals', async () => {
		const res = await request(app.getHttpServer()).get('/test-errors/boom').expect(500);
		expect(res.body).toEqual({
			statusCode: 500,
			error: 'Internal Server Error',
			message: 'Internal server error',
			requestId: expect.stringMatching(UUID),
		});
		expect(res.text).not.toContain('hunter2');
	});

	it('HttpException with a code keeps it', async () => {
		const res = await request(app.getHttpServer()).get('/test-errors/conflict').expect(409);
		expect(res.body).toMatchObject({
			statusCode: 409,
			error: 'Conflict',
			message: 'Email already registered',
			code: 'EMAIL_TAKEN',
		});
	});

	it('invalid body: 400 VALIDATION_FAILED with per-field details', async () => {
		const res = await request(app.getHttpServer())
			.post('/test-errors/things')
			.send({ name: '', address: {} })
			.expect(400);
		expect(res.body).toMatchObject({
			statusCode: 400,
			error: 'Bad Request',
			message: 'Validation failed',
			code: 'VALIDATION_FAILED',
		});
		expect(res.body.details.map((d: { path: string }) => d.path).sort()).toEqual([
			'address.city',
			'name',
		]);
	});

	it('malformed JSON: 400 in the common shape', async () => {
		const res = await request(app.getHttpServer())
			.post('/test-errors/things')
			.set('Content-Type', 'application/json')
			.send('{bad')
			.expect(400);
		expect(res.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
	});

	it('valid body passes through', () => {
		return request(app.getHttpServer())
			.post('/test-errors/things')
			.send({ name: 'x', address: { city: 'Warszawa' } })
			.expect(200, { name: 'x', address: { city: 'Warszawa' } });
	});
});
