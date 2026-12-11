import { inject } from 'vitest';

// Runs in each test worker before the spec files import AppModule (ConfigModule validates process.env).
const db = inject('db');

Object.assign(process.env, {
	NODE_ENV: 'test',
	// Quiet by default; `LOG_LEVEL=debug pnpm test:e2e` to see request logs.
	LOG_LEVEL: process.env.LOG_LEVEL ?? 'silent',
	MAIL_TRANSPORT: 'memory',
	WEB_APP_URL: 'http://localhost:4321',
	// createTestApp() injects a fake geocoder; if one slips through, it must not reach a real server.
	PHOTON_URL: 'http://photon.invalid',
	DB_HOST: db.DB_HOST,
	DB_PORT: String(db.DB_PORT),
	DB_USER: db.DB_USER,
	DB_PASSWORD: db.DB_PASSWORD,
	DB_NAME: db.DB_NAME,
});
