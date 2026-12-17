import { randomInt, randomUUID } from 'node:crypto';

import { EntityManager } from '@mikro-orm/postgresql';
import { type INestApplication, ServiceUnavailableException } from '@nestjs/common';
import request from 'supertest';

import { BuildingSchema } from '../src/buildings/building.entity.js';
import { GeocodingProvider } from '../src/geocoding/geocoding-provider.js';
import type { InMemoryMailer } from '../src/mail/in-memory.mailer.js';
import { Mailer } from '../src/mail/mailer.js';
import { ReviewRevisionSchema, ReviewSchema } from '../src/reviews/review.entity.js';
import { reviewPageSchema, reviewResponseSchema } from '../src/reviews/review.schemas.js';
import { UserSchema } from '../src/users/user.entity.js';
import { createTestApp } from './create-app.js';
import type { FakeGeocoder } from './fake-geocoder.js';

interface TestUser {
	id: string;
	email: string;
	cookie: string;
}

describe('Reviews (e2e)', () => {
	let app: INestApplication;
	let em: EntityManager;
	let geocoder: FakeGeocoder;

	const http = () => request(app.getHttpServer());

	async function newUser({ verified = true } = {}): Promise<TestUser> {
		const email = `user-${randomUUID()}@example.com`;
		const res = await http()
			.post('/api/auth/sign-up')
			.send({ email, password: 'correct horse battery' })
			.expect(201);
		if (verified) {
			await em.nativeUpdate(UserSchema, { id: res.body.id }, { emailVerifiedAt: new Date() });
		}
		const cookies = [res.headers['set-cookie']].flat() as string[];
		return { id: res.body.id, email, cookie: cookies.map((c) => c.split(';')[0]).join('; ') };
	}

	const newExternalId = () => `W${randomInt(1, 2 ** 47)}`;

	/** Far apart by default, so the 15 m rule only applies where a test wants it. */
	function newAddress(overrides: Partial<Parameters<FakeGeocoder['add']>[0]> = {}) {
		return geocoder.add({
			source: 'osm',
			externalId: newExternalId(),
			location: { lat: 49 + randomInt(0, 500_000) / 1e5, lng: 15 + randomInt(0, 800_000) / 1e5 },
			countryCode: 'PL',
			city: 'Warszawa',
			street: 'Testowa',
			houseNumber: '5A',
			postalCode: '00-120',
			address: 'Testowa 5A, 00-120 Warszawa',
			...overrides,
		});
	}

	const refTo = ({ source, externalId, location }: ReturnType<typeof newAddress>) => ({
		source,
		externalId,
		location,
	});

	const form = (building: object, overrides: object = {}) => ({
		building,
		residentType: 'tenant',
		livedFrom: '2021-03',
		livedTo: '2023-08',
		floor: 3,
		position: ['n', 'e'],
		description: 'Ciche podwórko, ciepło zimą.',
		ratings: { noiseOutside: 4, managingCompany: 2 },
		...overrides,
	});

	const post = (user: TestUser, body: object) =>
		http().post('/api/reviews').set('Cookie', user.cookie).send(body);

	const countBuildings = (externalId: string) =>
		em.fork().count(BuildingSchema, { source: 'osm', externalId });

	beforeAll(async () => {
		app = await createTestApp();
		em = app.get(EntityManager).fork();
		geocoder = app.get(GeocodingProvider);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	afterAll(async () => {
		await app.close();
	});

	it('the first review adds the building, with the address from the geocoder', async () => {
		const user = await newUser();
		const address = newAddress();

		const res = await post(
			user,
			form({ ...refTo(address), address: 'Fake 1', city: 'Nowhere' }),
		).expect(201);

		expect(reviewResponseSchema.parse(res.body)).toEqual(res.body);
		expect(res.body).toMatchObject({
			residentType: 'tenant',
			livedFrom: '2021-03',
			livedTo: '2023-08',
			floor: 3,
			position: ['n', 'e'],
			status: 'published',
			isMine: true,
			ratings: { noiseOutside: 4, managingCompany: 2, comfort: null },
		});
		expect(res.body).not.toHaveProperty('holdReasons');
		expect(res.body.building).toEqual({
			id: res.body.buildingId,
			address: address.address,
			city: 'Warszawa',
		});

		const building = await http().get(`/api/buildings/${res.body.buildingId}`).expect(200);
		expect(building.body).toMatchObject({
			address: address.address,
			city: 'Warszawa',
			houseNumber: '5A',
		});
		expect(building.body.location.lat).toBeCloseTo(address.location.lat, 6);
		expect(building.body.location.lng).toBeCloseTo(address.location.lng, 6);
	});

	it('the next review reuses the building without asking the geocoder', async () => {
		const address = newAddress();
		const first = await post(await newUser(), form(refTo(address))).expect(201);
		const calls = geocoder.calls.length;

		const byRef = await post(await newUser(), form(refTo(address))).expect(201);
		const byId = await post(await newUser(), form({ id: first.body.buildingId })).expect(201);

		expect(byRef.body.buildingId).toBe(first.body.buildingId);
		expect(byId.body.buildingId).toBe(first.body.buildingId);
		expect(geocoder.calls.length).toBe(calls);
	});

	it('simultaneous first reviews add one building, also under different OSM ids', async () => {
		const address = newAddress();
		// ~5 m north.
		const sameHouse = newAddress({
			houseNumber: '5a',
			location: { ...address.location, lat: address.location.lat + 0.00005 },
		});
		const users = await Promise.all(Array.from({ length: 6 }, () => newUser()));

		const responses = await Promise.all(
			users.map((user, i) => post(user, form(refTo(i % 2 ? address : sameHouse)))),
		);

		expect(responses.map((r) => r.status)).toEqual(users.map(() => 201));
		expect(new Set(responses.map((r) => r.body.buildingId)).size).toBe(1);
		expect(
			(await countBuildings(address.externalId)) + (await countBuildings(sameHouse.externalId)),
		).toBe(1);
	});

	it('another house number next door, or the same one further away, is another building', async () => {
		const user = await newUser();
		const address = newAddress();
		const nextDoor = newAddress({ houseNumber: '5B', location: address.location });
		const furtherAway = newAddress({
			location: { ...address.location, lat: address.location.lat + 0.0005 },
		});

		const ids = [];
		for (const a of [address, nextDoor, furtherAway]) {
			ids.push((await post(user, form(refTo(a))).expect(201)).body.buildingId);
		}
		expect(new Set(ids).size).toBe(3);
	});

	it('one review per user and building; a refused one adds no building', async () => {
		const user = await newUser();
		const address = newAddress();
		await post(user, form(refTo(address))).expect(201);
		const duplicate = await post(user, form(refTo(address))).expect(409);
		expect(duplicate.body.code).toBe('REVIEW_EXISTS');

		const abroad = newAddress({ countryCode: 'DE' });
		const foreign = await post(user, form(refTo(abroad))).expect(400);
		expect(foreign.body.code).toBe('COUNTRY_NOT_SUPPORTED');
		expect(await countBuildings(abroad.externalId)).toBe(0);
	});

	it('refuses unknown buildings, and is a 503 when the geocoder is down', async () => {
		const user = await newUser();
		const location = { lat: 52, lng: 21 };
		const reference = { source: 'osm', externalId: newExternalId(), location };

		const unrecognised = await post(user, form(reference)).expect(400);
		expect(unrecognised.body.code).toBe('BUILDING_NOT_RECOGNISED');
		const missing = await post(user, form({ id: randomUUID() })).expect(404);
		expect(missing.body.code).toBe('BUILDING_NOT_FOUND');

		vi.spyOn(geocoder, 'findBuilding').mockRejectedValue(new ServiceUnavailableException('secret'));
		const down = await post(user, form(reference)).expect(503);
		expect(down.body.message).toBe('Service Unavailable');
	});

	it('needs a signed-in user with a verified email', async () => {
		const address = newAddress();
		await http()
			.post('/api/reviews')
			.send(form(refTo(address)))
			.expect(401);
		const res = await post(await newUser({ verified: false }), form(refTo(address))).expect(403);
		expect(res.body.code).toBe('email_unverified');
		expect(await countBuildings(address.externalId)).toBe(0);
	});

	it('holds a review with personal data: only the author sees it, and why', async () => {
		const author = await newUser();
		const other = await newUser();
		const res = await post(
			author,
			form(refTo(newAddress()), { description: 'Dzwoń do sąsiada: 501 234 567' }),
		).expect(201);
		expect(res.body).toMatchObject({ status: 'held', holdReasons: ['phone'] });

		const url = `/api/reviews/${res.body.id}`;
		const mine = await http().get(url).set('Cookie', author.cookie).expect(200);
		expect(mine.body).toEqual(res.body);
		await http().get(url).expect(404);
		const hidden = await http().get(url).set('Cookie', other.cookie).expect(404);
		expect(hidden.body.code).toBe('REVIEW_NOT_FOUND');

		const list = await http().get(`/api/buildings/${res.body.buildingId}/reviews`).expect(200);
		expect(list.body).toEqual({ items: [], nextCursor: null });
	});

	it('pages through reviews newest first, without gaps, repeats or user data', async () => {
		const address = newAddress();
		const users: TestUser[] = [];
		const posted: string[] = [];
		let buildingId = '';
		for (let i = 0; i < 5; i++) {
			const user = await newUser();
			const res = await post(user, form(refTo(address))).expect(201);
			users.push(user);
			posted.push(res.body.id);
			buildingId = res.body.buildingId;
		}
		// Same moment: the id has to break the tie.
		await em.execute('update reviews set created_at = ? where id in (?, ?, ?)', [
			new Date(),
			posted[1],
			posted[2],
			posted[3],
		]);

		const seen: { id: string; isMine: boolean; createdAt: string }[] = [];
		let cursor: string | undefined;
		let raw = '';
		do {
			const res: request.Response = await http()
				.get(`/api/buildings/${buildingId}/reviews`)
				.query({ limit: 2, cursor })
				.set('Cookie', users[0].cookie)
				.expect(200);
			expect(reviewPageSchema.parse(res.body)).toEqual(res.body);
			seen.push(...res.body.items);
			raw += res.text;
			cursor = res.body.nextCursor ?? undefined;
		} while (cursor);

		expect(seen.map((r) => r.id).toSorted()).toEqual(posted.toSorted());
		const dates = seen.map((r) => r.createdAt);
		expect(dates).toEqual(dates.toSorted().toReversed());
		expect(seen.filter((r) => r.isMine).map((r) => r.id)).toEqual([posted[0]]);
		for (const user of users) {
			expect(raw).not.toContain(user.id);
			expect(raw).not.toContain(user.email);
		}
	});

	it('reading works with a stale session cookie', async () => {
		const { body } = await post(await newUser(), form(refTo(newAddress()))).expect(201);
		const res = await http()
			.get(`/api/reviews/${body.id}`)
			.set('Cookie', `__Host-sid=${'x'.repeat(43)}`)
			.expect(200);
		expect(res.body.isMine).toBe(false);
	});

	it('400 for a bad cursor or limit, 404 for an unknown building or review', async () => {
		const { body } = await post(await newUser(), form(refTo(newAddress()))).expect(201);
		const url = `/api/buildings/${body.buildingId}/reviews`;
		const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
		for (const query of [
			{ cursor: 'nonsense' },
			{ cursor: encode(['2024-01-01T00:00:00Z', 'not-a-uuid']) },
			{ cursor: encode([{ $ne: null }, randomUUID()]) },
			{ limit: 0 },
			{ limit: 51 },
		]) {
			const res = await http().get(url).query(query).expect(400);
			expect(res.body.code).toBe('VALIDATION_FAILED');
		}
		await http().get(`/api/buildings/${randomUUID()}/reviews`).expect(404);
		await http().get(`/api/reviews/${randomUUID()}`).expect(404);
	});

	it('validates the form before asking the geocoder', async () => {
		const user = await newUser();
		const calls = geocoder.calls.length;
		const ref = refTo(newAddress());
		const invalid: [object, string][] = [
			[{ floor: -1 }, 'floor'],
			[{ floor: 101 }, 'floor'],
			[{ position: ['x'] }, 'position.0'],
			[{ position: ['n', 'n'] }, 'position'],
			[{ ratings: {} }, 'ratings'],
			[{ ratings: { comfort: null } }, 'ratings'],
			[{ ratings: { comfort: 6 } }, 'ratings.comfort'],
			[{ description: 'a'.repeat(3001) }, 'description'],
			[{ description: 'a\0b' }, 'description'],
			[{ livedFrom: '2021-13' }, 'livedFrom'],
			[{ livedFrom: '2999-01', livedTo: null }, 'livedFrom'],
			[{ livedFrom: '2021-03', livedTo: '2021-02' }, 'livedTo'],
			[{ building: { ...ref, externalId: '1 or 1=1' } }, 'building.externalId'],
		];
		for (const [overrides, path] of invalid) {
			const res = await post(user, form(ref, overrides)).expect(400);
			expect(res.body.code).toBe('VALIDATION_FAILED');
			expect(
				res.body.details.map((d: { path: string }) => d.path),
				JSON.stringify(overrides).slice(0, 80),
			).toContain(path);
		}
		expect(geocoder.calls.length).toBe(calls);
	});

	it('accepts the limits themselves, and treats empty optional fields as unknown', async () => {
		const user = await newUser();
		const res = await post(
			user,
			form(refTo(newAddress()), {
				floor: 100,
				livedTo: undefined,
				position: undefined,
				description: `  ${'ż'.repeat(3000)}  `,
				ratings: { transport: 1 },
			}),
		).expect(201);
		expect(res.body.livedTo).toBeNull();
		expect(res.body.position).toEqual([]);
		expect(res.body.description).toHaveLength(3000);

		const blank = await post(
			user,
			form(refTo(newAddress()), { floor: 0, position: [], description: '   ' }),
		).expect(201);
		expect(blank.body.description).toBeNull();
		expect(blank.body.position).toEqual([]);
	});

	describe('editing', () => {
		const { building: _, ...edit } = form({});
		const put = (user: TestUser, id: string, body: object) =>
			http().put(`/api/reviews/${id}`).set('Cookie', user.cookie).send(body);
		const revisions = (reviewId: string) =>
			em.fork().find(ReviewRevisionSchema, { review: reviewId }, { orderBy: { createdAt: 'asc' } });

		it('replaces the whole review and keeps the public version it replaced', async () => {
			const user = await newUser();
			const { body: created } = await post(user, form(refTo(newAddress()))).expect(201);

			const res = await put(user, created.id, {
				...edit,
				livedTo: null,
				position: undefined,
				description: undefined,
				ratings: { comfort: 5 },
			}).expect(200);

			expect(reviewResponseSchema.parse(res.body)).toEqual(res.body);
			expect(res.body).toMatchObject({
				id: created.id,
				buildingId: created.buildingId,
				building: created.building,
				livedTo: null,
				position: [],
				description: null,
				status: 'published',
				ratings: { comfort: 5, noiseOutside: null, managingCompany: null },
			});
			expect(res.body.createdAt).toBe(created.createdAt);
			expect(res.body.updatedAt > created.updatedAt).toBe(true);

			const history = await revisions(created.id);
			expect(history).toHaveLength(1);
			expect(history[0].snapshot).toMatchObject({
				description: created.description,
				livedTo: '2023-08-01',
				noiseOutside: 4,
				building: created.buildingId,
			});
		});

		it('saving without changes writes no history', async () => {
			const user = await newUser();
			const { body: created } = await post(user, form(refTo(newAddress()))).expect(201);
			const res = await put(user, created.id, edit).expect(200);
			expect(res.body.updatedAt).toBe(created.updatedAt);
			expect(await revisions(created.id)).toHaveLength(0);
		});

		it('holds and publishes again; a held version never goes into history', async () => {
			const user = await newUser();
			const { body: created } = await post(user, form(refTo(newAddress()))).expect(201);
			const url = `/api/reviews/${created.id}`;

			const held = await put(user, created.id, {
				...edit,
				description: 'Pisz: jan@example.pl',
			}).expect(200);
			expect(held.body).toMatchObject({ status: 'held', holdReasons: ['email'] });
			await http().get(url).expect(404);

			const fixed = await put(user, created.id, { ...edit, description: 'Pisz przez formularz' });
			expect(fixed.body.status).toBe('published');
			expect(fixed.body).not.toHaveProperty('holdReasons');
			await http().get(url).expect(200);

			const history = await revisions(created.id);
			expect(history.map((r) => r.snapshot.description)).toEqual([created.description]);
			expect(JSON.stringify(history)).not.toContain('jan@example.pl');
		});

		it("only the author can edit; others get 404, and a removed review can't be edited", async () => {
			const author = await newUser();
			const { body: created } = await post(author, form(refTo(newAddress()))).expect(201);

			await http().put(`/api/reviews/${created.id}`).send(edit).expect(401);
			const other = await put(await newUser(), created.id, edit).expect(404);
			expect(other.body.code).toBe('REVIEW_NOT_FOUND');
			await put(author, randomUUID(), edit).expect(404);

			await em.nativeUpdate(ReviewSchema, { id: created.id }, { status: 'removed' });
			const removed = await put(author, created.id, edit).expect(409);
			expect(removed.body.code).toBe('REVIEW_REMOVED');
		});

		it('validates like posting, and ignores a building in the body', async () => {
			const user = await newUser();
			const { body: created } = await post(user, form(refTo(newAddress()))).expect(201);
			const bad = await put(user, created.id, { ...edit, floor: 101 }).expect(400);
			expect(bad.body.details[0].path).toBe('floor');

			const moved = await put(user, created.id, {
				...edit,
				building: { id: randomUUID() },
				floor: 7,
			}).expect(200);
			expect(moved.body).toMatchObject({ buildingId: created.buildingId, floor: 7 });
		});

		it('simultaneous edits each keep the version they replaced', async () => {
			const user = await newUser();
			const { body: created } = await post(user, form(refTo(newAddress()))).expect(201);
			const floors = [4, 5, 6, 7];
			const responses = await Promise.all(
				floors.map((floor) => put(user, created.id, { ...edit, floor })),
			);
			expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200]);

			const history = await revisions(created.id);
			const before = history.map((r) => r.snapshot.floor);
			expect(before).toHaveLength(4);
			expect(new Set(before).size).toBe(4);
		});
	});

	describe('deleting and listing your own', () => {
		it('lists only your reviews, newest first, held ones included', async () => {
			const user = await newUser();
			await post(await newUser(), form(refTo(newAddress()))).expect(201);
			const first = await post(user, form(refTo(newAddress()))).expect(201);
			const held = await post(
				user,
				form(refTo(newAddress()), { description: 'tel. 501 234 567' }),
			).expect(201);

			const res = await http().get('/api/me/reviews').set('Cookie', user.cookie).expect(200);
			expect(res.body.map((r: { id: string }) => r.id)).toEqual([held.body.id, first.body.id]);
			expect(res.body[1].building).toEqual(first.body.building);
			expect(res.body[0]).toMatchObject({ status: 'held', holdReasons: ['phone'], isMine: true });
			await http().get('/api/me/reviews').expect(401);
		});

		it('deletes your review with its history, keeps the building, and lets you post again', async () => {
			const user = await newUser();
			const address = newAddress();
			const { body: created } = await post(user, form(refTo(address))).expect(201);
			await http()
				.put(`/api/reviews/${created.id}`)
				.set('Cookie', user.cookie)
				.send({ ...form({}), building: undefined, floor: 9 })
				.expect(200);

			const other = await newUser();
			const forbidden = await http()
				.delete(`/api/reviews/${created.id}`)
				.set('Cookie', other.cookie)
				.expect(404);
			expect(forbidden.body.code).toBe('REVIEW_NOT_FOUND');
			await http().delete(`/api/reviews/${created.id}`).expect(401);

			await http().delete(`/api/reviews/${created.id}`).set('Cookie', user.cookie).expect(204);
			await http().delete(`/api/reviews/${created.id}`).set('Cookie', user.cookie).expect(404);
			await http().get(`/api/reviews/${created.id}`).set('Cookie', user.cookie).expect(404);
			expect(await em.fork().count(ReviewRevisionSchema, { review: created.id })).toBe(0);

			await http().get(`/api/buildings/${created.buildingId}`).expect(200);
			const again = await post(user, form({ id: created.buildingId })).expect(201);
			expect(again.body.id).not.toBe(created.id);
		});

		it('a removed review can still be deleted', async () => {
			const user = await newUser();
			const { body } = await post(user, form(refTo(newAddress()))).expect(201);
			await em.nativeUpdate(ReviewSchema, { id: body.id }, { status: 'removed' });
			await http().delete(`/api/reviews/${body.id}`).set('Cookie', user.cookie).expect(204);
		});
	});

	it('deleting the account deletes its reviews and keeps the building', async () => {
		const user = await newUser();
		const { body } = await post(user, form(refTo(newAddress()))).expect(201);
		await http()
			.delete('/api/me')
			.set('Cookie', user.cookie)
			.send({ password: 'correct horse battery' })
			.expect(200);
		const mailer = app.get(Mailer) as InMemoryMailer;
		const token = /token=([\w-]+)/.exec(mailer.lastTo(user.email)!.text)![1];
		await http().post('/api/me/confirm-deletion').send({ token }).expect(204);
		await http().get(`/api/reviews/${body.id}`).expect(404);
		await http().get(`/api/buildings/${body.buildingId}`).expect(200);
	});
});
