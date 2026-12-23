import { randomInt, randomUUID } from 'node:crypto';

import { EntityManager } from '@mikro-orm/postgresql';
import { type INestApplication, ServiceUnavailableException } from '@nestjs/common';
import request from 'supertest';

import { BuildingSchema } from '../src/buildings/building.entity.js';
import { buildingLookupSchema } from '../src/buildings/building.schemas.js';
import { type GeocodedBuilding, GeocodingProvider } from '../src/geocoding/geocoding-provider.js';
import { ReviewSchema } from '../src/reviews/review.entity.js';
import { searchResponseSchema } from '../src/search/search.schemas.js';
import { UserSchema } from '../src/users/user.entity.js';
import { createTestApp } from './create-app.js';
import type { FakeGeocoder } from './fake-geocoder.js';

describe('Search and lookup (e2e)', () => {
	let app: INestApplication;
	let em: EntityManager;
	let geocoder: FakeGeocoder;

	const http = () => request(app.getHttpServer());
	const search = (q: string) => http().get('/api/search').query({ q, country: 'PL' });
	const addresses = (res: request.Response) =>
		res.body.items.map((item: { address: string }) => item.address);

	/** The test database is shared: a street of its own keeps each test's results apart. */
	const newStreet = () => `Żółta${randomUUID().slice(0, 8)}`;

	function address(street: string, houseNumber: string): GeocodedBuilding {
		return {
			source: 'osm',
			externalId: `W${randomInt(1, 2 ** 47)}`,
			location: { lat: 49 + randomInt(0, 500_000) / 1e5, lng: 15 + randomInt(0, 800_000) / 1e5 },
			countryCode: 'PL',
			city: 'Łódź',
			street,
			houseNumber,
			postalCode: '90-001',
			address: `${street} ${houseNumber}, 90-001 Łódź`,
		};
	}

	async function store(...buildings: GeocodedBuilding[]): Promise<string[]> {
		const rows = buildings.map((building) => em.create(BuildingSchema, building));
		await em.flush();
		return rows.map((row) => row.id);
	}

	async function addReview(buildingId: string, status: 'published' | 'held' | 'removed') {
		const user = em.create(UserSchema, {
			email: `user-${randomUUID()}@example.com`,
			passwordHash: 'x',
		});
		em.create(ReviewSchema, {
			user,
			building: buildingId,
			status,
			residentType: 'tenant',
			livedFrom: '2021-03-01',
			floor: 1,
			position: [],
			comfort: 4,
		});
		await em.flush();
	}

	beforeAll(async () => {
		app = await createTestApp();
		geocoder = app.get(GeocodingProvider);
	});

	beforeEach(() => {
		em = app.get(EntityManager).fork();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	afterAll(async () => {
		await app.close();
	});

	describe('GET /api/search', () => {
		it('finds our buildings while typing, without accents, and counts published reviews', async () => {
			const street = newStreet();
			const [id] = await store(address(street, '44'));
			await addReview(id, 'published');
			await addReview(id, 'held');
			await addReview(id, 'removed');

			const typed = street.replace('Żółta', 'zolta');
			for (const q of [typed.slice(0, -1), `ul. ${typed} 4`, `LODZ ${typed}, 44`]) {
				const res = await search(q).expect(200);
				expect(searchResponseSchema.parse(res.body)).toEqual(res.body);
				expect(res.body).toEqual({
					items: [{ address: `${street} 44, 90-001 Łódź`, building: { id }, reviewCount: 1 }],
					incomplete: false,
				});
			}
		});

		it('matches starts of words only, and takes % and _ literally', async () => {
			const street = newStreet();
			await store(address(street, '44'));

			for (const q of [street.slice(2), `${street} _4`, `${street} %`]) {
				expect((await search(q).expect(200)).body.items).toEqual([]);
			}
		});

		it('suggests new addresses, which post as a review unchanged', async () => {
			const street = newStreet();
			const { source, externalId, location, address: text } = geocoder.add(address(street, '7'));

			const res = await search(`${street} 7`).expect(200);
			expect(res.body.items).toEqual([
				{ address: text, building: { source, externalId, location }, reviewCount: 0 },
			]);

			const signUp = await http()
				.post('/api/auth/sign-up')
				.send({ email: `user-${randomUUID()}@example.com`, password: 'correct horse battery' });
			await em.nativeUpdate(UserSchema, { id: signUp.body.id }, { emailVerifiedAt: new Date() });
			const posted = await http()
				.post('/api/reviews')
				.set('Cookie', [signUp.headers['set-cookie']].flat() as string[])
				.send({
					building: res.body.items[0].building,
					residentType: 'owner',
					livedFrom: '2021-03',
					floor: 1,
					ratings: { comfort: 5 },
				})
				.expect(201);

			const after = await search(`${street} 7`).expect(200);
			expect(after.body.items).toEqual([
				{ address: text, building: { id: posted.body.buildingId }, reviewCount: 1 },
			]);
		});

		it('shows a building once, whatever OSM id it comes with', async () => {
			const street = newStreet();
			const stored = address(street, '7a');
			const [id] = await store(stored);
			geocoder.add(stored);
			// ~5 m north, and spelled differently.
			geocoder.add({
				...address(street, '7A'),
				location: { ...stored.location, lat: stored.location.lat + 0.00005 },
				address: `${street} 7A, Łódź`,
			});
			// Not stored, and twice in OSM.
			const other = geocoder.add(address(street, '9'));
			geocoder.add({ ...address(street, '9'), address: other.address });

			const res = await search(street).expect(200);

			expect(res.body.items).toHaveLength(2);
			expect(res.body.items[0].building).toEqual({ id });
			expect(res.body.items[1].address).toBe(other.address);
		});

		it('asks the geocoder only when our buildings may not be enough', async () => {
			const street = newStreet();
			await store(address(street, '40'), address(street, '44'), address(street, '46'));
			geocoder.add(address(street, '4'));
			const asked = geocoder.searches.length;

			expect(addresses(await search(street).expect(200))).toHaveLength(3);
			expect(addresses(await search(`${street} 44`).expect(200))).toHaveLength(1);
			expect(geocoder.searches.length).toBe(asked + 1);

			const exact = await search(`${street} 4`).expect(200);
			expect(addresses(exact)[0]).toBe(`${street} 4, 90-001 Łódź`);
			expect(exact.body.items).toHaveLength(4);
		});

		it('geocoder down: our own results marked incomplete, or a 503 without any', async () => {
			const street = newStreet();
			const [id] = await store(address(street, '1'));
			vi.spyOn(geocoder, 'search').mockRejectedValue(new ServiceUnavailableException('secret'));

			const partial = await search(street).expect(200);
			expect(partial.body).toMatchObject({ items: [{ building: { id } }], incomplete: true });

			const down = await search(newStreet()).expect(503);
			expect(down.body.message).toBe('Service Unavailable');
		});

		it('400 for a short or missing text, and for a missing country or one we are not in', async () => {
			for (const query of [
				{ country: 'PL' },
				{ q: ' ab ', country: 'PL' },
				{ q: 'a\0bc', country: 'PL' },
				{ q: 'zlota' },
				{ q: 'zlota', country: 'DE' },
			]) {
				const res = await http().get('/api/search').query(query).expect(400);
				expect(res.body.code).toBe('VALIDATION_FAILED');
			}
		});
	});

	describe('GET /api/buildings/lookup', () => {
		const lookup = ({ source, externalId, location }: GeocodedBuilding, overrides: object = {}) =>
			http()
				.get('/api/buildings/lookup')
				.query({ source, externalId, ...location, ...overrides });

		it('gives the address of a new building, and stores nothing', async () => {
			const found = geocoder.add(address(newStreet(), '3'));

			const res = await lookup(found).expect(200);

			expect(buildingLookupSchema.parse(res.body)).toEqual(res.body);
			expect(res.body).toEqual({
				id: null,
				address: found.address,
				city: 'Łódź',
				countryCode: 'PL',
			});
			expect(await em.count(BuildingSchema, { externalId: found.externalId })).toBe(0);
		});

		it('gives our id for a building we have, also under another OSM id', async () => {
			const stored = address(newStreet(), '3');
			const [id] = await store(stored);
			const calls = geocoder.calls.length;
			expect((await lookup(stored).expect(200)).body).toMatchObject({
				id,
				address: stored.address,
			});
			expect(geocoder.calls.length).toBe(calls);

			const redrawn = geocoder.add({
				...address('Other', '3'),
				location: { ...stored.location, lat: stored.location.lat + 0.00005 },
			});
			expect((await lookup(redrawn).expect(200)).body).toMatchObject({
				id,
				address: stored.address,
			});
		});

		it('refuses what can’t be reviewed, and is a 503 when the geocoder is down', async () => {
			const unknown = address('Unknown', '1');
			expect((await lookup(unknown).expect(400)).body.code).toBe('BUILDING_NOT_RECOGNISED');

			const abroad = geocoder.add({ ...address('Abroad', '1'), countryCode: 'DE' });
			expect((await lookup(abroad).expect(400)).body.code).toBe('COUNTRY_NOT_SUPPORTED');

			for (const overrides of [{ source: 'x' }, { externalId: '1' }, { lat: 91 }, { lng: 'x' }]) {
				const res = await lookup(unknown, overrides).expect(400);
				expect(res.body.code).toBe('VALIDATION_FAILED');
			}

			vi.spyOn(geocoder, 'findBuilding').mockRejectedValue(new ServiceUnavailableException());
			await lookup(unknown).expect(503);
		});
	});
});
