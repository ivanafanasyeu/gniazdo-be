import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { type Env, isPublicPhoton } from '../config/env.js';
import { GeocodingProvider } from './geocoding-provider.js';
import { PhotonGeocoder } from './photon.geocoder.js';
import { RequestLimiter } from './request-limiter.js';

// The public server bans heavy users. Our own server needs no limit.
const PUBLIC_PHOTON_LIMITS = { intervalMs: 1_000, maxPerDay: 500, maxWaitMs: 3_000 };

export function createGeocoder(photonUrl: string): GeocodingProvider {
	return new PhotonGeocoder(
		photonUrl,
		isPublicPhoton(photonUrl) ? new RequestLimiter(PUBLIC_PHOTON_LIMITS) : undefined,
	);
}

@Module({
	providers: [
		{
			provide: GeocodingProvider,
			inject: [ConfigService],
			useFactory: (config: ConfigService<Env, true>) =>
				createGeocoder(config.get('PHOTON_URL', { infer: true })),
		},
	],
	exports: [GeocodingProvider],
})
export class GeocodingModule {}
