import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { Options } from 'pino-http';

import type { Env } from '../config/env.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Probes hit these every few seconds; logging them only adds noise. */
const UNLOGGED_PATHS = new Set(['/health', '/ready']);

/**
 * Defence in depth: request bodies and headers are never serialized (see `serializers`), but a
 * stray `logger.info({ user })` must still not write credentials or emails (GDPR minimisation).
 */
export const REDACT_PATHS = [
	'req.headers.cookie',
	'req.headers.authorization',
	'res.headers["set-cookie"]',
	'password',
	'*.password',
	'passwordHash',
	'*.passwordHash',
	'token',
	'*.token',
	'email',
	'*.email',
];

/** Reuses a well-formed incoming `x-request-id` (UUID only: it lands in logs and headers). */
export function requestId(req: IncomingMessage, res: ServerResponse): string {
	const incoming = req.headers['x-request-id'];
	const id = typeof incoming === 'string' && UUID.test(incoming) ? incoming : randomUUID();
	res.setHeader('X-Request-Id', id);
	return id;
}

/** Path without the query string: queries can carry search terms typed by users. */
function pathOf(url: string | undefined): string {
	return (url ?? '').split('?', 1)[0];
}

export function createPinoHttpOptions(env: Pick<Env, 'NODE_ENV' | 'LOG_LEVEL'>): Options {
	return {
		level: env.LOG_LEVEL,
		genReqId: requestId,
		autoLogging: { ignore: (req) => UNLOGGED_PATHS.has(pathOf(req.url)) },
		customLogLevel: (_req, res, err) => {
			if (err || res.statusCode >= 500) return 'error';
			if (res.statusCode >= 400) return 'warn';
			return 'info';
		},
		// No headers, no body, no IP: method, path and id are enough to follow a request.
		serializers: {
			req: (req: { id: string; method: string; url: string }) => ({
				id: req.id,
				method: req.method,
				path: pathOf(req.url),
			}),
			res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
		},
		redact: { paths: REDACT_PATHS, censor: '[redacted]' },
		transport:
			env.NODE_ENV === 'development'
				? { target: 'pino-pretty', options: { singleLine: true, translateTime: 'SYS:HH:MM:ss.l' } }
				: undefined,
	};
}
