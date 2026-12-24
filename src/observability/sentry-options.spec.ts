import type { ErrorEvent } from '@sentry/nestjs';

import { scrubBreadcrumb, scrubEvent, sentryOptions } from './sentry-options.js';

describe('sentryOptions', () => {
	it('is undefined without a DSN, so Sentry never starts', () => {
		expect(sentryOptions({ NODE_ENV: 'development' })).toBeUndefined();
	});

	it('defaults the environment to NODE_ENV', () => {
		const options = sentryOptions({
			NODE_ENV: 'production',
			SENTRY_DSN: 'https://k@o1.ingest.de.sentry.io/1',
		});
		expect(options?.environment).toBe('production');
	});
});

describe('scrubEvent', () => {
	const event = (): ErrorEvent => ({
		type: undefined,
		message: 'No user anna@example.com',
		request: {
			method: 'POST',
			url: 'http://localhost:3000/api/search?q=Testowa+5&country=PL',
			query_string: 'q=Testowa+5&country=PL',
			headers: { cookie: 'gniazdo_session=secret', 'user-agent': 'x' },
			cookies: { gniazdo_session: 'secret' },
			data: '{"password":"hunter2"}',
			env: { REMOTE_ADDR: '203.0.113.7' },
		},
		user: { id: 'u-1', email: 'anna@example.com', ip_address: '203.0.113.7' },
		exception: { values: [{ type: 'Error', value: 'Failed for anna@example.com' }] },
		breadcrumbs: [
			{
				category: 'http',
				message: 'mail to łucja@przykład.pl',
				data: {
					method: 'GET',
					url: 'https://photon.example/api?q=Testowa',
					status_code: 200,
					body: 'x',
				},
			},
		],
	});

	it('keeps only the method and path of the request', () => {
		expect(scrubEvent(event()).request).toEqual({
			method: 'POST',
			url: 'http://localhost:3000/api/search',
		});
	});

	it('keeps only the user id', () => {
		expect(scrubEvent(event()).user).toEqual({ id: 'u-1' });
	});

	it('replaces emails in the message and exception', () => {
		const scrubbed = scrubEvent(event());
		expect(scrubbed.message).toBe('No user [email]');
		expect(scrubbed.exception?.values?.[0].value).toBe('Failed for [email]');
	});

	it('scrubs breadcrumbs: no query string, no extra data, no emails', () => {
		expect(scrubEvent(event()).breadcrumbs).toEqual([
			{
				category: 'http',
				message: 'mail to [email]',
				data: { method: 'GET', url: 'https://photon.example/api', status_code: 200 },
			},
		]);
	});

	it('leaves a breadcrumb without data alone', () => {
		expect(scrubBreadcrumb({ category: 'console', message: 'ok' })).toEqual({
			category: 'console',
			message: 'ok',
		});
	});
});
