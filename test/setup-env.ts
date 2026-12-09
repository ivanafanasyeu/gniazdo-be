import { inject } from 'vitest';

// Runs in each test worker before the spec files import AppModule (ConfigModule validates process.env).
const db = inject('db');

Object.assign(process.env, {
	NODE_ENV: 'test',
	DB_HOST: db.DB_HOST,
	DB_PORT: String(db.DB_PORT),
	DB_USER: db.DB_USER,
	DB_PASSWORD: db.DB_PASSWORD,
	DB_NAME: db.DB_NAME,
});
