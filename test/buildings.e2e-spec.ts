import { randomUUID } from 'node:crypto';

import { EntityManager } from '@mikro-orm/postgresql';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { BuildingSchema } from '../src/buildings/building.entity.js';
import { buildingResponseSchema } from '../src/buildings/building.schemas.js';
import { OrganizationSchema } from '../src/organizations/organization.entity.js';
import { RATING_KEYS, ReviewSchema } from '../src/reviews/review.entity.js';
import { UserSchema } from '../src/users/user.entity.js';
import { createTestApp } from './create-app.js';

describe('Buildings (e2e)', () => {
	let app: INestApplication;
	let em: EntityManager;

	const http = () => request(app.getHttpServer());

	const building = () => ({
		source: 'osm',
		externalId: `W${randomUUID()}`,
		location: { lat: 52.2319, lng: 21.0024 },
		countryCode: 'PL',
		address: 'Złota 44, 00-120 Warszawa',
	});

	beforeAll(async () => {
		app = await createTestApp();
	});

	beforeEach(() => {
		em = app.get(EntityManager).fork();
	});

	afterAll(async () => {
		await app.close();
	});

	it('returns the building with its developer, without signing in', async () => {
		const developer = em.create(OrganizationSchema, { name: 'Example Dev', countryCode: 'PL' });
		const row = em.create(BuildingSchema, {
			...building(),
			city: 'Warszawa',
			street: 'Złota',
			houseNumber: '44',
			postalCode: '00-120',
			developer,
		});
		await em.flush();

		const res = await http().get(`/api/buildings/${row.id}`).expect(200);

		expect(res.body).toEqual({
			id: row.id,
			address: 'Złota 44, 00-120 Warszawa',
			countryCode: 'PL',
			city: 'Warszawa',
			street: 'Złota',
			houseNumber: '44',
			postalCode: '00-120',
			location: { lat: 52.2319, lng: 21.0024 },
			developer: { id: developer.id, name: 'Example Dev' },
			scores: {
				reviewCount: 0,
				overall: null,
				ratings: Object.fromEntries(RATING_KEYS.map((key) => [key, null])),
			},
		});
		expect(buildingResponseSchema.safeParse(res.body).success).toBe(true);
	});

	it('scores are averages of published reviews; overall is the average of the categories', async () => {
		const row = em.create(BuildingSchema, building());
		const other = em.create(BuildingSchema, building());
		const review = (ratings: object, rest: object = {}) =>
			em.create(ReviewSchema, {
				user: em.create(UserSchema, {
					email: `user-${randomUUID()}@example.com`,
					passwordHash: 'x',
				}),
				building: row,
				residentType: 'tenant',
				livedFrom: '2021-03-01',
				floor: 1,
				position: [],
				...ratings,
				...rest,
			});
		review({ noiseOutside: 5, comfort: 2 });
		review({ noiseOutside: 4 });
		review({ noiseOutside: 4 });
		review({ comfort: 1, parking: 1 }, { status: 'held' });
		review({ comfort: 1, parking: 1 }, { status: 'removed' });
		review({ comfort: 1, parking: 1 }, { building: other });
		await em.flush();

		const res = await http().get(`/api/buildings/${row.id}`).expect(200);

		expect(buildingResponseSchema.parse(res.body)).toEqual(res.body);
		expect(res.body.scores).toMatchObject({
			reviewCount: 3,
			// (4.333… + 2) / 2
			overall: 3.2,
			ratings: {
				noiseOutside: { average: 4.3, count: 3 },
				comfort: { average: 2, count: 1 },
				parking: null,
			},
		});
	});

	it('returns null for what is unknown', async () => {
		const row = em.create(BuildingSchema, building());
		await em.flush();

		const res = await http().get(`/api/buildings/${row.id}`).expect(200);

		expect(res.body).toMatchObject({
			city: null,
			street: null,
			houseNumber: null,
			postalCode: null,
			developer: null,
		});
	});

	it('404 for an unknown id, 400 for a malformed one', async () => {
		const missing = await http().get(`/api/buildings/${randomUUID()}`).expect(404);
		expect(missing.body.code).toBe('BUILDING_NOT_FOUND');

		const malformed = await http().get('/api/buildings/not-a-uuid').expect(400);
		expect(malformed.body.code).toBe('VALIDATION_FAILED');
	});

	it('stores longitude and latitude the right way round, and fills the search column', async () => {
		const row = em.create(BuildingSchema, building());
		await em.flush();

		const [stored] = await em.execute(
			`select ST_Y(location::geometry) as lat, ST_X(location::geometry) as lng,
				address_search as search
			from buildings where id = ?`,
			[row.id],
		);

		expect(stored).toEqual({ lat: 52.2319, lng: 21.0024, search: ' zlota 44 00-120 warszawa' });
	});

	it('a loaded location is not seen as changed, and a changed one is saved', async () => {
		const created = em.create(BuildingSchema, building());
		await em.flush();

		const other = em.fork();
		const row = await other.findOneOrFail(BuildingSchema, { id: created.id });
		other.getUnitOfWork().computeChangeSets();
		expect(other.getUnitOfWork().getChangeSets()).toEqual([]);

		row.location = { lat: 50.0614, lng: 19.9372 };
		await other.flush();

		const after = await em.fork().findOneOrFail(BuildingSchema, { id: created.id });
		expect(after.location).toEqual({ lat: 50.0614, lng: 19.9372 });
	});

	it('refuses the same external reference twice', async () => {
		const data = building();
		em.create(BuildingSchema, data);
		await em.flush();
		em.create(BuildingSchema, data);
		await expect(em.flush()).rejects.toThrow(/buildings_source_external_id_unique/);
	});
});
