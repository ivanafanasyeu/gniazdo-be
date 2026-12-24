import { z } from 'zod';

/** Shared community server: development only, throttled in PhotonGeocoder (decisions/0012). */
const PUBLIC_PHOTON_URL = 'https://photon.komoot.io';

export function isPublicPhoton(url: string): boolean {
	return new URL(url).hostname.replace(/\.$/, '') === new URL(PUBLIC_PHOTON_URL).hostname;
}

const trustedProxy = z.union([
	z.ipv4(),
	z.ipv6(),
	z.cidrv4(),
	z.cidrv6(),
	z.enum(['loopback', 'linklocal', 'uniquelocal']),
]);

const variables = z.object({
	NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
	HOST: z.string().default('0.0.0.0'),
	PORT: z.coerce.number().int().positive().default(3000),
	LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

	DB_HOST: z.string().min(1),
	DB_PORT: z.coerce.number().int().positive().default(5432),
	DB_USER: z.string().min(1),
	DB_PASSWORD: z.string().min(1),
	DB_NAME: z.string().min(1),

	/** The frontend: verification links point to it, and its origin may sign in. */
	WEB_APP_URL: z.url().default('http://localhost:4321'),

	/** `mailpit` (local SMTP catcher) until a production provider is chosen (Q21); `memory` in tests. */
	MAIL_TRANSPORT: z.enum(['mailpit', 'memory']).default('mailpit'),
	MAILPIT_URL: z.url().default('http://localhost:8025'),
	MAIL_FROM: z.string().min(3).default('gniazdo <no-reply@gniazdo.local>'),

	PHOTON_URL: z.url({ protocol: /^https?$/ }).optional(),

	/**
	 * Proxies between the visitor and the API (the frontend server, a reverse proxy), comma
	 * separated. Rate limits count by the address they forward in `X-Forwarded-For`; empty trusts
	 * no one, so a visitor can't pick their own address. Addresses only, not a hop count: with a
	 * count, Express reads the header whoever connects.
	 */
	TRUSTED_PROXIES: z
		.string()
		.default('')
		.transform((value) =>
			value
				.split(',')
				.map((part) => part.trim())
				.filter(Boolean),
		)
		.pipe(z.array(trustedProxy)),

	/** Unset: no error tracking, nothing leaves the app (decisions/0019). */
	SENTRY_DSN: z.preprocess((value) => (value === '' ? undefined : value), z.url().optional()),
	/** Defaults to NODE_ENV. */
	SENTRY_ENVIRONMENT: z.string().min(1).optional(),
});

/** Read before the app starts, so only what Sentry needs (`src/observability/instrument.ts`). */
export const sentryEnvSchema = variables.pick({
	NODE_ENV: true,
	SENTRY_DSN: true,
	SENTRY_ENVIRONMENT: true,
});
export type SentryEnv = z.infer<typeof sentryEnvSchema>;

export const envSchema = variables.transform((env, ctx) => {
	const PHOTON_URL = env.PHOTON_URL ?? PUBLIC_PHOTON_URL;
	if (env.NODE_ENV === 'production' && isPublicPhoton(PHOTON_URL)) {
		ctx.addIssue({
			code: 'custom',
			path: ['PHOTON_URL'],
			message: `Set it to our own Photon server: ${PUBLIC_PHOTON_URL} is for development only`,
		});
	}
	return { ...env, PHOTON_URL };
});

export type Env = z.infer<typeof envSchema>;
