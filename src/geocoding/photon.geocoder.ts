import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';

import {
	type BuildingReference,
	type GeocodedBuilding,
	GeocodingProvider,
} from './geocoding-provider.js';
import type { RequestLimiter } from './request-limiter.js';

const TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 1_000;
const REFUSED_PAUSE_MS = 10 * 60 * 1000;

const featureSchema = z.object({
	geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
	properties: z.object({
		osm_type: z.string(),
		osm_id: z.number(),
		osm_key: z.string().optional(),
		housenumber: z.string().optional(),
		street: z.string().optional(),
		city: z.string().optional(),
		locality: z.string().optional(),
		postcode: z.string().optional(),
		countrycode: z.string().length(2).optional(),
	}),
});
const responseSchema = z.object({ features: z.array(featureSchema) });
type Feature = z.infer<typeof featureSchema>;

// Shops and restaurants carry their building's address too, under other keys.
const BUILDING_KEYS = new Set(['building', 'place']);

function toBuilding({ geometry, properties }: Feature): GeocodedBuilding | null {
	const { housenumber, countrycode, osm_key } = properties;
	if (!housenumber || !countrycode || !osm_key || !BUILDING_KEYS.has(osm_key)) return null;

	const [lng, lat] = geometry.coordinates;
	const city = properties.city ?? properties.locality ?? null;
	const street = properties.street ?? null;
	// `buildings.postal_code` is varchar(10); OSM sometimes lists several codes in one value.
	const postalCode =
		properties.postcode && properties.postcode.length <= 10 ? properties.postcode : null;
	// Villages without street names: "Kowalewo 12".
	const firstLine = [street ?? city, housenumber].filter(Boolean).join(' ');
	const secondLine = [postalCode, city].filter(Boolean).join(' ');
	return {
		source: 'osm',
		externalId: `${properties.osm_type}${properties.osm_id}`,
		location: { lat, lng },
		countryCode: countrycode.toUpperCase(),
		city,
		street,
		houseNumber: housenumber,
		postalCode,
		address: [firstLine, secondLine].filter(Boolean).join(', '),
	};
}

export class PhotonGeocoder extends GeocodingProvider {
	private readonly logger = new Logger(PhotonGeocoder.name);
	private readonly cache = new Map<
		string,
		{ expiresAt: number; result: Promise<GeocodedBuilding | null> }
	>();
	private pausedUntil = 0;

	constructor(
		private readonly baseUrl: string,
		private readonly limiter?: RequestLimiter,
	) {
		super();
	}

	/** Caches the promise, so identical simultaneous lookups share one request. */
	findBuilding(reference: BuildingReference): Promise<GeocodedBuilding | null> {
		const { externalId, location } = reference;
		const key = `${externalId}@${location.lat.toFixed(5)},${location.lng.toFixed(5)}`;
		const cached = this.cache.get(key);
		if (cached && cached.expiresAt > Date.now()) return cached.result;

		const result = this.lookUp(reference);
		this.cache.delete(key);
		this.cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, result });
		if (this.cache.size > CACHE_MAX_ENTRIES) {
			this.cache.delete(this.cache.keys().next().value!);
		}
		result.catch(() => {
			if (this.cache.get(key)?.result === result) this.cache.delete(key);
		});
		return result;
	}

	/** Photon has no lookup by id: ask what is at the location and pick the match. */
	private async lookUp({
		externalId,
		location,
	}: BuildingReference): Promise<GeocodedBuilding | null> {
		const features = await this.request('reverse', {
			lat: String(location.lat),
			lon: String(location.lng),
			radius: '0.05',
			limit: '50',
			layer: 'house',
			// Local names ("Warszawa"), whatever the server's default is.
			lang: 'default',
		});
		for (const feature of features) {
			const building = toBuilding(feature);
			if (building?.externalId === externalId) return building;
		}
		return null;
	}

	private async request(path: string, params: Record<string, string>): Promise<Feature[]> {
		this.assertNotPaused();
		if (this.limiter && !(await this.limiter.acquire())) {
			throw this.unavailable('our own request limit is reached');
		}
		// Photon may have refused another request while this one waited for its turn.
		this.assertNotPaused();

		const url = new URL(path, this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`);
		url.search = new URLSearchParams(params).toString();
		let res: Response;
		let body: unknown;
		try {
			res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
			body = res.ok ? await res.json() : undefined;
		} catch (cause) {
			throw this.unavailable('request failed', cause);
		}
		if (res.status === 429 || res.status === 403) {
			this.pausedUntil = Date.now() + REFUSED_PAUSE_MS;
			this.logger.warn(`Photon answered ${res.status}: no requests for 10 minutes`);
		}
		if (!res.ok) throw this.unavailable(`HTTP ${res.status}`);

		const parsed = responseSchema.safeParse(body);
		if (!parsed.success) throw this.unavailable('unexpected response', parsed.error);
		return parsed.data.features;
	}

	private assertNotPaused(): void {
		if (Date.now() < this.pausedUntil) throw this.unavailable('paused after a refusal');
	}

	private unavailable(reason: string, cause?: unknown): ServiceUnavailableException {
		return new ServiceUnavailableException(`Photon unavailable: ${reason}`, { cause });
	}
}
