import { envSchema } from './env.js';

const base = { DB_HOST: 'db', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'n' };

describe('PHOTON_URL', () => {
	it('defaults to the public server in development', () => {
		expect(envSchema.parse({ ...base, NODE_ENV: 'development' }).PHOTON_URL).toBe(
			'https://photon.komoot.io',
		);
	});

	it.each([undefined, 'https://photon.komoot.io', 'http://PHOTON.komoot.io/api'])(
		'is refused in production when it is %s',
		(PHOTON_URL) => {
			const result = envSchema.safeParse({ ...base, NODE_ENV: 'production', PHOTON_URL });
			expect(result.error?.issues[0].path).toEqual(['PHOTON_URL']);
		},
	);

	it('accepts our own server in production', () => {
		const env = { ...base, NODE_ENV: 'production', PHOTON_URL: 'http://photon:2322' };
		expect(envSchema.parse(env).PHOTON_URL).toBe('http://photon:2322');
	});
});

describe('TRUSTED_PROXIES', () => {
	const parse = (TRUSTED_PROXIES?: string) => envSchema.safeParse({ ...base, TRUSTED_PROXIES });

	it('trusts no one when unset or empty', () => {
		expect(parse().data?.TRUSTED_PROXIES).toEqual([]);
		expect(parse('').data?.TRUSTED_PROXIES).toEqual([]);
	});

	it('takes addresses, ranges and names, comma separated', () => {
		expect(parse(' 10.0.0.5, 172.16.0.0/12,fd00::/8, loopback ').data?.TRUSTED_PROXIES).toEqual([
			'10.0.0.5',
			'172.16.0.0/12',
			'fd00::/8',
			'loopback',
		]);
	});

	it.each(['1', 'true', 'proxy.internal', '10.0.0.300'])('refuses %s', (value) => {
		expect(parse(value).error?.issues[0].path[0]).toBe('TRUSTED_PROXIES');
	});
});

describe('SENTRY_DSN', () => {
	it('treats empty as unset, as in .env.example', () => {
		expect(envSchema.parse({ ...base, SENTRY_DSN: '' }).SENTRY_DSN).toBeUndefined();
	});

	it('refuses something that is not a URL', () => {
		expect(() => envSchema.parse({ ...base, SENTRY_DSN: 'abc' })).toThrow();
	});
});
