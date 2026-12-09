/**
 * `pnpm openapi:export`: writes openapi.json, the committed contract gniazdo-fe generates from.
 * Runs from dist: tsx (esbuild) drops the decorator metadata Nest injects by.
 */
import { writeFileSync } from 'node:fs';

import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module.js';
import { configureApp } from '../app.setup.js';
import { createOpenApiDocument } from './openapi.document.js';
import { serializeOpenApi } from './serialize.js';

try {
	const app = configureApp(
		await NestFactory.create(AppModule, { logger: ['error'], abortOnError: false }),
	);
	writeFileSync('openapi.json', serializeOpenApi(createOpenApiDocument(app)));
	await app.close();
	console.log('Wrote openapi.json');
} catch (error) {
	console.error(error);
	process.exitCode = 1;
}
