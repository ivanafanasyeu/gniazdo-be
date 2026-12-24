// Loaded with `node --import` before the app, as Sentry requires for ESM: it hooks into modules as
// they load. Tests never load it, so they send nothing.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

import * as Sentry from '@sentry/nestjs';

import { sentryEnvSchema } from '../config/env.js';
import { sentryOptions } from './sentry-options.js';

// ConfigModule reads .env only later, when the app module is built.
if (existsSync('.env')) {
	process.loadEnvFile('.env');
}

// The Docker image has no git: there SENTRY_RELEASE is passed in, or the release stays unset.
function release(): string | undefined {
	if (process.env.SENTRY_RELEASE) return process.env.SENTRY_RELEASE;
	try {
		return execFileSync('git', ['rev-parse', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] })
			.toString()
			.trim();
	} catch {
		return undefined;
	}
}

const options = sentryOptions(sentryEnvSchema.parse(process.env), release());
if (options) Sentry.init(options);
