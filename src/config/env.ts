import { z } from 'zod';

export const envSchema = z.object({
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
});

export type Env = z.infer<typeof envSchema>;
