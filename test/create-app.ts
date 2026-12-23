import { PasswordHasher } from '@nestjs/authentication';
import type { INestApplication, Type } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import type { Env } from '../src/config/env.js';
import { GeocodingProvider } from '../src/geocoding/geocoding-provider.js';
import { RateLimitGuard } from '../src/rate-limit/rate-limit.guard.js';
import { FakeGeocoder } from './fake-geocoder.js';

/**
 * Cheap password hash (the default costs ~0.3 s per hash), and never a real geocoder. Rate limits
 * are off unless asked for: every test connects from the same address.
 */
export async function createTestApp(
	options: { controllers?: Type[]; rateLimits?: boolean; env?: Partial<Env> } = {},
): Promise<INestApplication> {
	let builder = Test.createTestingModule({
		imports: [AppModule],
		controllers: options.controllers ?? [],
	})
		.overrideProvider(PasswordHasher)
		.useValue(new PasswordHasher({ logN: 10 }))
		.overrideProvider(GeocodingProvider)
		.useValue(new FakeGeocoder());
	if (!options.rateLimits) {
		builder = builder.overrideProvider(RateLimitGuard).useValue({ canActivate: () => true });
	}
	const moduleFixture = await builder.compile();
	const config = moduleFixture.get<ConfigService<Env, true>>(ConfigService);
	for (const [key, value] of Object.entries(options.env ?? {})) {
		config.set(key as keyof Env, value as never);
	}
	const app = moduleFixture.createNestApplication({ bufferLogs: true });
	configureApp(app);
	await app.init();
	return app;
}
