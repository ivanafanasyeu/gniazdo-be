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
