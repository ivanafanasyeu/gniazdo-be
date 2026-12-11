import { PasswordHasher } from '@nestjs/authentication';
import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { GeocodingProvider } from '../src/geocoding/geocoding-provider.js';
import { FakeGeocoder } from './fake-geocoder.js';

/** Cheap password hash (the default costs ~0.3 s per hash), and never a real geocoder. */
export async function createTestApp(
	options: { controllers?: Type[] } = {},
): Promise<INestApplication> {
	const moduleFixture = await Test.createTestingModule({
		imports: [AppModule],
		controllers: options.controllers ?? [],
	})
		.overrideProvider(PasswordHasher)
		.useValue(new PasswordHasher({ logN: 10 }))
		.overrideProvider(GeocodingProvider)
		.useValue(new FakeGeocoder())
		.compile();
	const app = moduleFixture.createNestApplication({ bufferLogs: true });
	configureApp(app);
	await app.init();
	return app;
}
