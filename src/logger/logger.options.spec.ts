import { createServer } from 'node:http';
import { Writable } from 'node:stream';

import { pinoHttp } from 'pino-http';
import request from 'supertest';

import { createPinoHttpOptions } from './logger.options.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function appWithCapturedLogs() {
	const lines: Record<string, any>[] = [];
	const stream = new Writable({
		write(chunk, _enc, done) {
			lines.push(JSON.parse(String(chunk)));
			done();
		},
	});
	const log = pinoHttp(createPinoHttpOptions({ NODE_ENV: 'test', LOG_LEVEL: 'info' }), stream);
	const server = createServer((req, res) => {
		log(req, res);
		req.log.info({ email: 'a@b.pl', user: { email: 'a@b.pl', password: 'p' } }, 'app line');
		res.statusCode = req.url?.startsWith('/missing') ? 404 : 200;
		res.end('ok');
	});
	return { server, lines };
}

describe('logger options', () => {
	it('logs method, path and id only: no headers, query string, or body', async () => {
		const { server, lines } = appWithCapturedLogs();
		await request(server)
			.post('/api/search?q=Marszałkowska+5')
			.set('Cookie', 'sid=secret')
			.set('Authorization', 'Bearer secret')
			.send({ password: 'hunter2' })
			.expect(200);

		const completed = lines.find((l) => l.msg === 'request completed');
		expect(completed?.req).toEqual({
			id: expect.stringMatching(UUID),
			method: 'POST',
			path: '/api/search',
		});
		expect(completed?.res).toEqual({ statusCode: 200 });
		const all = JSON.stringify(lines);
		expect(all).not.toContain('secret');
		expect(all).not.toContain('hunter2');
		expect(all).not.toContain('Marsza');
	});

	it('redacts emails and passwords that app code logs', async () => {
		const { server, lines } = appWithCapturedLogs();
		await request(server).get('/').expect(200);

		const appLine = lines.find((l) => l.msg === 'app line');
		expect(appLine?.email).toBe('[redacted]');
		expect(appLine?.user).toEqual({ email: '[redacted]', password: '[redacted]' });
	});

	it('logs 4xx as warn', async () => {
		const { server, lines } = appWithCapturedLogs();
		await request(server).get('/missing').expect(404);
		expect(lines.find((l) => l.msg === 'request completed')?.level).toBe(40);
	});

	it('does not log health probes', async () => {
		const { server, lines } = appWithCapturedLogs();
		await request(server).get('/health').expect(200);
		await request(server).get('/ready').expect(200);
		expect(lines.filter((l) => l.msg === 'request completed')).toEqual([]);
	});

	it('reuses a UUID x-request-id and replaces anything else', async () => {
		const { server } = appWithCapturedLogs();
		const id = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
		await request(server).get('/').set('X-Request-Id', id).expect('X-Request-Id', id);

		const res = await request(server)
			.get('/')
			.set('X-Request-Id', 'not-a-uuid<script>')
			.expect(200);
		expect(res.headers['x-request-id']).toMatch(UUID);
	});
});
