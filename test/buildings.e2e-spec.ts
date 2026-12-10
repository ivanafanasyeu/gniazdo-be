import { randomUUID } from 'node:crypto';

import { EntityManager } from '@mikro-orm/postgresql';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { BuildingSchema } from '../src/buildings/building.entity.js';
import { buildingResponseSchema } from '../src/buildings/building.schemas.js';
import { OrganizationSchema } from '../src/organizations/organization.entity.js';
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
		});
		expect(buildingResponseSchema.safeParse(res.body).success).toBe(true);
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
				address_search @@ plainto_tsquery('simple', 'złota 44') as matches
			from buildings where id = ?`,
			[row.id],
		);

		expect(stored).toEqual({ lat: 52.2319, lng: 21.0024, matches: true });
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
