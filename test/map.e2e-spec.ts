import { randomUUID } from 'node:crypto';

import { EntityManager } from '@mikro-orm/postgresql';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { BuildingSchema } from '../src/buildings/building.entity.js';
import { cellSize } from '../src/map/map-grid.js';
import { mapBuildingsSchema } from '../src/map/map.schemas.js';
import { MAX_BUILDINGS } from '../src/map/map.service.js';
import { ReviewSchema } from '../src/reviews/review.entity.js';
import { UserSchema } from '../src/users/user.entity.js';
import { createTestApp } from './create-app.js';

type Point = { lat: number; lng: number };

describe('Map (e2e)', () => {
	let app: INestApplication;
	let em: EntityManager;
	let area = 0;

	const http = () => request(app.getHttpServer());
	const get = (bbox: string, zoom: number | string) =>
		http().get('/api/map/buildings').query({ bbox, zoom });

	/**
	 * Other tests store buildings in Warsaw, and the database is shared: each test gets its own
	 * empty stretch of the South Pacific.
	 */
	function newArea(): Point {
		area += 1;
		return { lat: -40, lng: -170 + area * 2 };
	}

	const box = (p: Point, half: number) =>
		[p.lng - half, p.lat - half, p.lng + half, p.lat + half].join(',');

	async function store(
		points: Point[],
		reviews: (i: number) => object[] = () => [{ status: 'published', comfort: 3 }],
	): Promise<string[]> {
		const user = em.create(UserSchema, {
			email: `map-${randomUUID()}@example.com`,
			passwordHash: 'x',
		});
		const rows = points.map((location, i) => {
			const building = em.create(BuildingSchema, {
				source: 'osm',
				externalId: `W${randomUUID()}`,
				location,
				countryCode: 'PL',
				address: `Testowa ${i + 1}`,
			});
			for (const review of reviews(i)) {
				em.create(ReviewSchema, {
					user: em.create(UserSchema, {
						email: `map-${randomUUID()}@example.com`,
						passwordHash: 'x',
					}),
					building,
					residentType: 'tenant',
					livedFrom: '2021-03-01',
					floor: 1,
					position: [],
					...review,
				});
			}
			return building;
		});
		em.persist(user);
		await em.flush();
		return rows.map((row) => row.id);
	}

	beforeAll(async () => {
		app = await createTestApp();
	});

	beforeEach(() => {
		em = app.get(EntityManager).fork();
	});

	afterAll(async () => {
		await app.close();
	});

	it('returns the reviewed buildings in the box with their score, without signing in', async () => {
		const c = newArea();
		const [rated, other, heldOnly, removedOnly, outside] = await store(
			[c, { lat: c.lat + 0.01, lng: c.lng }, c, c, { lat: c.lat + 0.5, lng: c.lng }],
			(i) =>
				[
					[
						{ status: 'published', noiseOutside: 5, comfort: 2 },
						{ status: 'published', noiseOutside: 4 },
						{ status: 'held', noiseOutside: 1 },
					],
					[{ status: 'published', comfort: 3 }],
					[{ status: 'held', comfort: 3 }],
					[{ status: 'removed', comfort: 3 }],
					[{ status: 'published', comfort: 3 }],
				][i],
		);

		const res = await get(box(c, 0.1), 14).expect(200);

		expect(mapBuildingsSchema.parse(res.body)).toEqual(res.body);
		const ids = res.body.items.map((item: { id: string }) => item.id);
		expect(ids).not.toContain(heldOnly);
		expect(ids).not.toContain(removedOnly);
		expect(ids).not.toContain(outside);
		expect(res.body.items).toEqual(
			expect.arrayContaining([
				{
					type: 'building',
					id: rated,
					location: c,
					address: 'Testowa 1',
					// (4.5 + 2) / 2, rounded as on the building page
					score: 3.3,
					reviewCount: 2,
				},
				expect.objectContaining({ id: other, score: 3, reviewCount: 1 }),
			]),
		);
		expect(res.body.items).toHaveLength(2);
	});

	it(`groups more than ${MAX_BUILDINGS} buildings on a grid, keeping a lone one as a building`, async () => {
		const zoom = 10;
		const cell = cellSize(zoom);
		const start = newArea();
		// The middle of a cell, so the cluster stays inside it.
		const c = {
			lat: (Math.floor(start.lat / cell) + 0.5) * cell,
			lng: (Math.floor(start.lng / cell) + 0.5) * cell,
		};
		const cluster = Array.from({ length: MAX_BUILDINGS + 5 }, (_, i) => ({
			lat: c.lat + ((i % 15) - 7) * 0.001,
			lng: c.lng + (Math.floor(i / 15) - 7) * 0.001,
		}));
		const lone = { lat: c.lat, lng: c.lng + 5 * cell };
		const ids = await store([...cluster, lone]);

		const res = await get(box({ lat: c.lat, lng: c.lng + 2 * cell }, 4 * cell), zoom).expect(200);

		expect(mapBuildingsSchema.parse(res.body)).toEqual(res.body);
		expect(res.body.items).toHaveLength(2);
		const group = res.body.items.find((item: { type: string }) => item.type === 'group');
		expect(group).toMatchObject({ count: cluster.length });
		expect(group).not.toHaveProperty('score');
		expect(group.location.lat).toBeCloseTo(c.lat, 2);
		const [west, south, east, north] = group.bounds;
		expect(west).toBeCloseTo(c.lng - 0.007, 6);
		expect(east).toBeCloseTo(c.lng + 0.006, 6);
		expect(south).toBeCloseTo(c.lat - 0.007, 6);
		expect(north).toBeCloseTo(c.lat + 0.007, 6);
		expect(res.body.items).toContainEqual(
			expect.objectContaining({ type: 'building', id: ids.at(-1), reviewCount: 1 }),
		);
	});

	it('an empty area has no items', async () => {
		const res = await get(box(newArea(), 0.1), 14).expect(200);
		expect(res.body).toEqual({ items: [] });
	});

	it('400 for a malformed box or zoom, and a box too big for the zoom', async () => {
		for (const [bbox, zoom] of [
			['1,2,3', 10],
			['21,52,20,53', 10],
			['20,52,21,53', 23],
			['20,52,21,53', ''],
			['14.07,49.0,24.15,54.84', 10],
		] as const) {
			const res = await get(bbox, zoom).expect(400);
			expect(res.body.code).toBe('VALIDATION_FAILED');
		}
		await http().get('/api/map/buildings').query({ zoom: 10 }).expect(400);
	});
});
