import { ServiceUnavailableException } from '@nestjs/common';

import { PhotonGeocoder } from './photon.geocoder.js';
import { RequestLimiter } from './request-limiter.js';

const building = {
	type: 'Feature',
	properties: {
		osm_type: 'W',
		osm_id: 33068248,
		osm_key: 'building',
		osm_value: 'apartments',
		type: 'house',
		housenumber: '44',
		name: 'Złota 44',
		street: 'Złota',
		city: 'Warszawa',
		postcode: '00-120',
		countrycode: 'PL',
	},
	geometry: { type: 'Point', coordinates: [21.0024451, 52.2312136] },
};
const bank = {
	...building,
	properties: { ...building.properties, osm_type: 'N', osm_id: 6959408786, osm_key: 'amenity' },
};

const location = { lat: 52.2312136, lng: 21.0024451 };
const reference = { externalId: 'W33068248', location };

const answer = (...features: unknown[]) =>
	Response.json({ type: 'FeatureCollection', features }, { status: 200 });

describe('PhotonGeocoder', () => {
	const fetch = vi.fn<typeof globalThis.fetch>();
	let geocoder: PhotonGeocoder;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		fetch.mockReset().mockImplementation(async () => answer(bank, building));
		vi.stubGlobal('fetch', fetch);
		geocoder = new PhotonGeocoder('http://photon:2322');
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('finds the building by id at the given location', async () => {
		expect(await geocoder.findBuilding(reference)).toEqual({
			source: 'osm',
			externalId: 'W33068248',
			location,
			countryCode: 'PL',
			city: 'Warszawa',
			street: 'Złota',
			houseNumber: '44',
			postalCode: '00-120',
			address: 'Złota 44, 00-120 Warszawa',
		});
		const url = new URL(String(fetch.mock.calls[0][0]));
		expect(url.origin + url.pathname).toBe('http://photon:2322/reverse');
		expect(url.searchParams.get('lat')).toBe('52.2312136');
		expect(url.searchParams.get('lon')).toBe('21.0024451');
	});

	it('uses the village name where there are no streets', async () => {
		const { street: _, ...properties } = building.properties;
		fetch.mockResolvedValue(
			answer({
				...building,
				properties: { ...properties, city: 'Kowalewo', postcode: '06-500', housenumber: '12' },
			}),
		);
		expect((await geocoder.findBuilding(reference))?.address).toBe('Kowalewo 12, 06-500 Kowalewo');
	});

	it.each([
		['another id', { ...reference, externalId: 'W1' }],
		['a bank in the building', { ...reference, externalId: 'N6959408786' }],
	])('returns null for %s', async (_, ref) => {
		expect(await geocoder.findBuilding(ref)).toBeNull();
	});

	it('returns null for a building without a house number', async () => {
		const { housenumber: _, ...properties } = building.properties;
		fetch.mockResolvedValue(answer({ ...building, properties }));
		expect(await geocoder.findBuilding(reference)).toBeNull();
	});

	it.each([
		['a network error or timeout', () => Promise.reject(new DOMException('x', 'TimeoutError'))],
		['a server error', async () => new Response('', { status: 500 })],
		['a body that is not JSON', async () => new Response('<html>')],
		['an unexpected body', async () => Response.json({ hello: 1 })],
	])('is a 503 on %s, and is asked again next time', async (_, response) => {
		fetch.mockImplementationOnce(response);
		await expect(geocoder.findBuilding(reference)).rejects.toThrow(ServiceUnavailableException);
		expect(await geocoder.findBuilding(reference)).not.toBeNull();
	});

	it('shares one request between simultaneous lookups and caches it for a day', async () => {
		await Promise.all([geocoder.findBuilding(reference), geocoder.findBuilding(reference)]);
		vi.advanceTimersByTime(23 * 60 * 60 * 1000);
		await geocoder.findBuilding(reference);
		expect(fetch).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(2 * 60 * 60 * 1000);
		await geocoder.findBuilding(reference);
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it.each([429, 403])('stops calling for 10 minutes after a %i', async (status) => {
		fetch.mockResolvedValueOnce(new Response('', { status }));
		await expect(geocoder.findBuilding(reference)).rejects.toThrow(ServiceUnavailableException);

		vi.advanceTimersByTime(9 * 60 * 1000);
		await expect(geocoder.findBuilding(reference)).rejects.toThrow(ServiceUnavailableException);
		expect(fetch).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(2 * 60 * 1000);
		expect(await geocoder.findBuilding(reference)).not.toBeNull();
	});

	it('sends nothing once the limiter refuses', async () => {
		const limiter = new RequestLimiter({ intervalMs: 1_000, maxPerDay: 0, maxWaitMs: 3_000 });
		const limited = new PhotonGeocoder('http://photon:2322', limiter);
		await expect(limited.findBuilding(reference)).rejects.toThrow(ServiceUnavailableException);
		expect(fetch).not.toHaveBeenCalled();
	});

	describe('search', () => {
		it('suggests buildings in the country, without shops or places abroad', async () => {
			const abroad = {
				...building,
				properties: { ...building.properties, osm_id: 7, countrycode: 'CZ' },
			};
			fetch.mockResolvedValue(answer(bank, abroad, building));

			const found = await geocoder.search('Złota 44', 'PL');

			expect(found.map((b) => b.externalId)).toEqual(['W33068248']);
			const url = new URL(String(fetch.mock.calls[0][0]));
			expect(url.origin + url.pathname).toBe('http://photon:2322/api');
			expect(url.searchParams.get('q')).toBe('złota 44');
			expect(url.searchParams.get('bbox')).toBe('14.07,49.0,24.15,54.84');
		});

		it('asks once for the same text, and answers the lookup of a pick without a request', async () => {
			await geocoder.search('Złota 44', 'PL');
			await geocoder.search('  złota   44 ', 'PL');
			expect(await geocoder.findBuilding(reference)).toMatchObject({ houseNumber: '44' });
			expect(fetch).toHaveBeenCalledTimes(1);
		});

		it('waits less for its turn than a lookup', async () => {
			const limiter = new RequestLimiter({ intervalMs: 2_000, maxPerDay: 100, maxWaitMs: 3_000 });
			const limited = new PhotonGeocoder('http://photon:2322', limiter);
			await limited.search('złota', 'PL');
			await expect(limited.search('złota 4', 'PL')).rejects.toThrow(ServiceUnavailableException);
			expect(fetch).toHaveBeenCalledTimes(1);
		});
	});
});
