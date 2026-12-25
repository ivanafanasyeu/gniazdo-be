import { randomInt, randomUUID } from 'node:crypto';

import { EntityManager } from '@mikro-orm/postgresql';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { GeocodingProvider } from '../src/geocoding/geocoding-provider.js';
import type { InMemoryMailer } from '../src/mail/in-memory.mailer.js';
import { Mailer } from '../src/mail/mailer.js';
import { ReportSchema } from '../src/reports/report.entity.js';
import { reportReceivedSchema } from '../src/reports/report.schemas.js';
import { ReportsService } from '../src/reports/reports.service.js';
import { ReviewSchema } from '../src/reviews/review.entity.js';
import { UserSchema } from '../src/users/user.entity.js';
import { createTestApp } from './create-app.js';
import type { FakeGeocoder } from './fake-geocoder.js';

interface TestUser {
	id: string;
	email: string;
	cookie: string;
}

describe('Reports (e2e)', () => {
	let app: INestApplication;
	let em: EntityManager;
	let geocoder: FakeGeocoder;
	let mailer: InMemoryMailer;
	let reports: ReportsService;

	const http = () => request(app.getHttpServer());

	async function newUser(language = 'en'): Promise<TestUser> {
		const email = `user-${randomUUID()}@example.com`;
		const res = await http()
			.post('/api/auth/sign-up')
			.send({ email, password: 'correct horse battery', language })
			.expect(201);
		await em.nativeUpdate(UserSchema, { id: res.body.id }, { emailVerifiedAt: new Date() });
		const cookies = [res.headers['set-cookie']].flat() as string[];
		return { id: res.body.id, email, cookie: cookies.map((c) => c.split(';')[0]).join('; ') };
	}

	async function newReview(author: TestUser, description = 'Ciche podwórko.') {
		const address = geocoder.add({
			source: 'osm',
			externalId: `W${randomInt(1, 2 ** 47)}`,
			location: { lat: 49 + randomInt(0, 500_000) / 1e5, lng: 15 + randomInt(0, 800_000) / 1e5 },
			countryCode: 'PL',
			city: 'Kraków',
			street: 'Zgłoszona',
			houseNumber: String(randomInt(1, 999)),
			postalCode: '30-001',
			address: `Zgłoszona ${randomInt(1, 999)}, 30-001 Kraków`,
		});
		const res = await http()
			.post('/api/reviews')
			.set('Cookie', author.cookie)
			.send({
				building: {
					source: address.source,
					externalId: address.externalId,
					location: address.location,
				},
				residentType: 'tenant',
				livedFrom: '2021-03',
				floor: 2,
				description,
				ratings: { noiseOutside: 4 },
			})
			.expect(201);
		return { id: res.body.id as string, buildingId: res.body.buildingId as string, address };
	}

	const report = (reviewId: string, body: object, user?: TestUser) => {
		const req = http().post(`/api/reviews/${reviewId}/reports`);
		if (user) req.set('Cookie', user.cookie);
		return req.send({ reason: 'spam', goodFaith: true, ...body });
	};

	const sentTo = (email: string) => mailer.sent.filter((m) => m.to === email);

	beforeAll(async () => {
		app = await createTestApp();
		em = app.get(EntityManager).fork();
		geocoder = app.get(GeocodingProvider);
		mailer = app.get(Mailer);
		reports = app.get(ReportsService);
	});

	afterAll(async () => {
		await app.close();
	});

	describe('reporting', () => {
		it('signed out with an email: saved, confirmed in the chosen language', async () => {
			const review = await newReview(await newUser());
			const email = `reporter-${randomUUID()}@example.com`;

			const res = await report(review.id, {
				reason: 'personal_data',
				details: 'Imię i nazwisko sąsiada w drugim zdaniu.',
				email: email.toUpperCase(),
				language: 'pl',
			}).expect(202);

			expect(reportReceivedSchema.parse(res.body)).toEqual(res.body);
			expect(res.body.confirmationSent).toBe(true);
			const saved = await em.fork().findOneOrFail(ReportSchema, { id: res.body.id });
			expect(saved).toMatchObject({
				status: 'open',
				reason: 'personal_data',
				details: 'Imię i nazwisko sąsiada w drugim zdaniu.',
				reporterEmail: email,
				reporterLanguage: 'pl',
				reporter: null,
			});
			const [mail] = sentTo(email);
			expect(mail.subject).toBe('Otrzymaliśmy Twoje zgłoszenie — gniazdo');
			expect(mail.text).toContain(review.address.address);
		});

		it('signed out without an email: saved, nothing sent, no language kept', async () => {
			const review = await newReview(await newUser());
			const before = mailer.sent.length;

			const res = await report(review.id, { language: 'uk' }).expect(202);

			expect(res.body.confirmationSent).toBe(false);
			expect(mailer.sent).toHaveLength(before);
			const saved = await em.fork().findOneOrFail(ReportSchema, { id: res.body.id });
			expect(saved).toMatchObject({ reporterEmail: null, reporterLanguage: null });
		});

		it('a failed confirmation still saves the report, and says it was not sent', async () => {
			const review = await newReview(await newUser());
			const send = vi.spyOn(mailer, 'send').mockRejectedValue(new Error('SMTP down'));

			try {
				const res = await report(review.id, { email: `r-${randomUUID()}@example.com` }).expect(202);
				expect(res.body.confirmationSent).toBe(false);
				expect(await em.fork().count(ReportSchema, { id: res.body.id })).toBe(1);
			} finally {
				send.mockRestore();
			}
		});

		it('signed in: the account’s email and language, never the email in the body', async () => {
			const review = await newReview(await newUser());
			const reporter = await newUser('uk');
			const other = `other-${randomUUID()}@example.com`;

			const res = await report(review.id, { email: other }, reporter).expect(202);
			expect(res.body.confirmationSent).toBe(true);

			const saved = await em.fork().findOneOrFail(ReportSchema, { id: res.body.id });
			expect(saved).toMatchObject({ reporterEmail: null, reporter: { id: reporter.id } });
			expect(sentTo(other)).toHaveLength(0);
			expect(sentTo(reporter.email).at(-1)?.subject).toBe('Ми отримали вашу скаргу — gniazdo');
		});

		it('one open report per signed-in user and review', async () => {
			const review = await newReview(await newUser());
			const reporter = await newUser();
			await report(review.id, {}, reporter).expect(202);

			const res = await report(review.id, { reason: 'fake' }, reporter).expect(409);
			expect(res.body.code).toBe('REPORT_EXISTS');

			// Signed out there is nothing to tell reports apart by.
			await report(review.id, {}).expect(202);
			await report(review.id, {}).expect(202);
		});

		it('refuses the author’s own review', async () => {
			const author = await newUser();
			const review = await newReview(author);

			const res = await report(review.id, {}, author).expect(403);
			expect(res.body.code).toBe('OWN_REVIEW');
		});

		it('404 for a review that is not published, or does not exist', async () => {
			const author = await newUser();
			const held = await newReview(author, 'Dzwońcie: 600 700 800');

			const res = await report(held.id, {}).expect(404);
			expect(res.body.code).toBe('REVIEW_NOT_FOUND');
			await report(randomUUID(), {}).expect(404);
		});

		it('validates the form', async () => {
			const review = await newReview(await newUser());

			const other = await report(review.id, { reason: 'other' }).expect(400);
			expect(other.body.details).toContainEqual(expect.objectContaining({ path: 'details' }));
			const noFaith = await report(review.id, { goodFaith: false }).expect(400);
			expect(noFaith.body.details).toContainEqual(expect.objectContaining({ path: 'goodFaith' }));
			await report(review.id, { reason: 'rude' }).expect(400);
			await report(review.id, { email: 'not-an-email' }).expect(400);
			await report(review.id, { details: 'x'.repeat(2001) }).expect(400);
			await report('not-a-uuid', {}).expect(400);
		});
	});

	describe('resolving', () => {
		it('removal: hidden, scores drop it, author gets the statement, reporters the decision', async () => {
			const author = await newUser('pl');
			const review = await newReview(author);
			const reporter = await newUser('be');
			const anonymous = `anon-${randomUUID()}@example.com`;
			const first = await report(review.id, { reason: 'defamation' }, reporter).expect(202);
			const second = await report(review.id, { email: anonymous, language: 'en' }).expect(202);
			const silent = await report(review.id, {}).expect(202);

			const result = await reports.resolve(
				second.body.id,
				{ decision: 'remove', ground: 'defamation' },
				'Opinia zarzuca zarządcy przestępstwo bez żadnych podstaw.',
			);

			expect(result).toEqual({
				reviewId: review.id,
				resolved: 3,
				authorNotified: true,
				reportersNotified: 2,
				failures: [],
			});
			const fresh = em.fork();
			expect((await fresh.findOneOrFail(ReviewSchema, { id: review.id })).status).toBe('removed');
			const saved = await fresh.find(ReportSchema, {
				id: [first.body.id, second.body.id, silent.body.id],
			});
			for (const each of saved) {
				expect(each).toMatchObject({
					status: 'resolved_removed',
					ground: 'defamation',
					statementOfReasons: 'Opinia zarzuca zarządcy przestępstwo bez żadnych podstaw.',
					reporterEmail: null,
				});
				expect(each.resolvedAt).toBeInstanceOf(Date);
			}

			const statement = sentTo(author.email).at(-1);
			expect(statement?.subject).toBe('Twoja opinia została usunięta — gniazdo');
			expect(statement?.text).toContain('Zawiera twierdzenia, które mogą bezprawnie naruszać');
			expect(statement?.text).toContain('Opinia zarzuca zarządcy przestępstwo');
			expect(statement?.text).not.toContain(reporter.email);
			expect(sentTo(reporter.email).at(-1)?.subject).toBe('Рашэнне па вашай скарзе — gniazdo');
			expect(sentTo(anonymous).at(-1)?.text).toContain('We have removed the review of');

			await http().get(`/api/reviews/${review.id}`).expect(404);
			const mine = await http()
				.get(`/api/reviews/${review.id}`)
				.set('Cookie', author.cookie)
				.expect(200);
			expect(mine.body.status).toBe('removed');
			const building = await http().get(`/api/buildings/${review.buildingId}`).expect(200);
			expect(building.body.scores.reviewCount).toBe(0);
			await report(review.id, {}).expect(404);
		});

		it('keep: the review stays, only the reporters hear, resolving again is refused', async () => {
			const author = await newUser();
			const review = await newReview(author);
			const reporter = await newUser();
			const res = await report(review.id, { reason: 'fake' }, reporter).expect(202);
			const authorMails = sentTo(author.email).length;

			const result = await reports.resolve(
				res.body.id,
				{ decision: 'keep' },
				'The review describes the building, not a person.',
			);

			expect(result).toMatchObject({ resolved: 1, authorNotified: false, reportersNotified: 1 });
			const saved = await em.fork().findOneOrFail(ReportSchema, { id: res.body.id });
			expect(saved).toMatchObject({ status: 'resolved_kept', ground: null });
			expect(sentTo(author.email)).toHaveLength(authorMails);
			expect(sentTo(reporter.email).at(-1)?.text).toContain('decided to keep it online');
			await http().get(`/api/reviews/${review.id}`).expect(200);

			await expect(reports.resolve(res.body.id, { decision: 'keep' }, 'Again.')).rejects.toThrow(
				'already resolved',
			);
			// A new report after a decision is a new case.
			await report(review.id, { reason: 'fake' }, reporter).expect(202);
		});

		it('a failed email is reported; the decision stands and the address is kept to retry by hand', async () => {
			const review = await newReview(await newUser());
			const anonymous = `anon-${randomUUID()}@example.com`;
			const res = await report(review.id, { email: anonymous }).expect(202);
			const send = vi.spyOn(mailer, 'send').mockRejectedValue(new Error('SMTP down'));

			try {
				const result = await reports.resolve(res.body.id, { decision: 'keep' }, 'Fine as it is.');
				expect(result.failures).toEqual([`reporter of report ${res.body.id}`]);
			} finally {
				send.mockRestore();
			}
			const saved = await em.fork().findOneOrFail(ReportSchema, { id: res.body.id });
			expect(saved).toMatchObject({ status: 'resolved_kept', reporterEmail: anonymous });
		});

		it('deleting the review deletes its reports', async () => {
			const author = await newUser();
			const review = await newReview(author);
			const res = await report(review.id, {}).expect(202);

			await http().delete(`/api/reviews/${review.id}`).set('Cookie', author.cookie).expect(204);

			expect(await em.fork().count(ReportSchema, { id: res.body.id })).toBe(0);
		});
	});
});
