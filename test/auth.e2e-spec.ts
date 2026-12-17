import { randomUUID } from 'node:crypto';

import { EntityManager } from '@mikro-orm/postgresql';
import { Authenticate } from '@nestjs/authentication';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import request from 'supertest';

import type { InMemoryMailer } from '../src/mail/in-memory.mailer.js';
import { Mailer } from '../src/mail/mailer.js';
import { createTestApp } from './create-app.js';

/** Stands in for "post a review": needs a verified email. */
@Controller('test-verified')
class VerifiedOnlyController {
	@Get()
	@Authenticate({ verifiedEmail: true })
	ok() {
		return { ok: true };
	}
}

const PASSWORD = 'correct horse battery';

describe('Auth (e2e)', () => {
	let app: INestApplication;
	let mailer: InMemoryMailer;
	let em: EntityManager;

	const http = () => request(app.getHttpServer());
	const newEmail = () => `user-${randomUUID()}@example.com`;

	function cookieOf(res: request.Response): string {
		const header = [res.headers['set-cookie'] ?? []].flat() as string[];
		const sid = header.find((c) => /sid=/.test(c));
		expect(sid, 'session cookie set').toBeDefined();
		return sid!.split(';')[0];
	}

	function tokenFromLastMail(email: string, path = '/verify-email'): string {
		const mail = mailer.lastTo(email);
		expect(mail, `mail to ${email}`).toBeDefined();
		const url = new URL(/https?:\/\/\S+/.exec(mail!.text)![0]);
		expect(url.origin + url.pathname).toBe(`http://localhost:4321${path}`);
		return url.searchParams.get('token')!;
	}

	async function signUp(email = newEmail()) {
		const res = await http()
			.post('/api/auth/sign-up')
			.send({ email, password: PASSWORD })
			.expect(201);
		return { email, cookie: cookieOf(res), user: res.body };
	}

	beforeAll(async () => {
		app = await createTestApp({ controllers: [VerifiedOnlyController] });
		mailer = app.get(Mailer) as InMemoryMailer;
		em = app.get(EntityManager);
	});

	afterAll(async () => {
		await app.close();
	});

	it('closes routes by default: 401 in the common error shape', async () => {
		const res = await http().get('/api/me').expect(401);
		expect(res.body).toMatchObject({ statusCode: 401, error: 'Unauthorized' });
		expect(res.body.requestId).toBeDefined();
	});

	it('sign-up → verify email → posting allowed', async () => {
		const { email, cookie, user } = await signUp(`  Mixed-${randomUUID()}@Example.com `);
		expect(user).toMatchObject({ email: email.trim().toLowerCase(), emailVerified: false });
		expect(user).not.toHaveProperty('passwordHash');

		await http().get('/api/me').set('Cookie', cookie).expect(200);
		const blocked = await http().get('/api/test-verified').set('Cookie', cookie).expect(403);
		expect(blocked.body.code).toBe('email_unverified');

		const token = tokenFromLastMail(user.email);
		await http().post('/api/auth/verify-email').send({ token }).expect(204);
		// Single use.
		const reused = await http().post('/api/auth/verify-email').send({ token }).expect(400);
		expect(reused.body.code).toBe('INVALID_TOKEN');

		const me = await http().get('/api/me').set('Cookie', cookie).expect(200);
		expect(me.body.emailVerified).toBe(true);
		await http().get('/api/test-verified').set('Cookie', cookie).expect(200, { ok: true });
	});

	it('resend sends a new link; refused once verified', async () => {
		const { email, cookie } = await signUp();
		const first = tokenFromLastMail(email);
		await http().post('/api/auth/verify-email/resend').set('Cookie', cookie).expect(204);
		const second = tokenFromLastMail(email);
		expect(second).not.toBe(first);

		await http().post('/api/auth/verify-email').send({ token: second }).expect(204);
		const res = await http()
			.post('/api/auth/verify-email/resend')
			.set('Cookie', cookie)
			.expect(400);
		expect(res.body.code).toBe('EMAIL_ALREADY_VERIFIED');
	});

	it('duplicate sign-up is 409 EMAIL_TAKEN', async () => {
		const { email } = await signUp();
		const res = await http()
			.post('/api/auth/sign-up')
			.send({ email: email.toUpperCase(), password: PASSWORD })
			.expect(409);
		expect(res.body.code).toBe('EMAIL_TAKEN');
	});

	it('sign-up validates the body', async () => {
		const res = await http()
			.post('/api/auth/sign-up')
			.send({ email: 'not-an-email', password: 'short' })
			.expect(400);
		expect(res.body.code).toBe('VALIDATION_FAILED');
		expect(res.body.details.map((d: { path: string }) => d.path).sort()).toEqual([
			'email',
			'password',
		]);
		expect(JSON.stringify(res.body)).not.toContain('short');
	});

	it('wrong password and unknown email get the same answer', async () => {
		const { email } = await signUp();
		const wrong = await http()
			.post('/api/auth/sign-in')
			.send({ email, password: 'nope-nope-nope' })
			.expect(401);
		const unknown = await http()
			.post('/api/auth/sign-in')
			.send({ email: newEmail(), password: 'nope-nope-nope' })
			.expect(401);
		delete wrong.body.requestId;
		delete unknown.body.requestId;
		expect(wrong.body).toEqual(unknown.body);
		expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
	});

	it('sign-in from another site is refused; from the web app it is allowed', async () => {
		const { email } = await signUp();
		await http()
			.post('/api/auth/sign-in')
			.set('Origin', 'https://evil.example')
			.send({ email, password: PASSWORD })
			.expect(403);
		await http()
			.post('/api/auth/sign-in')
			.set('Origin', 'http://localhost:4321')
			.send({ email, password: PASSWORD })
			.expect(200);
	});

	it('sessions: list, revoke another, sign out, sign out everywhere', async () => {
		const { email, cookie: first } = await signUp();
		const signIn = await http()
			.post('/api/auth/sign-in')
			.set('User-Agent', 'TestBrowser/1.0')
			.send({ email, password: PASSWORD })
			.expect(200);
		const second = cookieOf(signIn);

		const list = await http().get('/api/auth/sessions').set('Cookie', second).expect(200);
		expect(list.body).toHaveLength(2);
		const current = list.body.find((s: { current: boolean }) => s.current);
		expect(current.userAgent).toBe('TestBrowser/1.0');
		const other = list.body.find((s: { current: boolean }) => !s.current);

		await http().delete(`/api/auth/sessions/${other.id}`).set('Cookie', second).expect(204);
		await http().get('/api/me').set('Cookie', first).expect(401);
		await http().delete(`/api/auth/sessions/${other.id}`).set('Cookie', second).expect(404);

		await http().post('/api/auth/sign-out').set('Cookie', second).expect(204);
		await http().get('/api/me').set('Cookie', second).expect(401);

		const a = cookieOf(
			await http().post('/api/auth/sign-in').send({ email, password: PASSWORD }).expect(200),
		);
		const b = cookieOf(
			await http().post('/api/auth/sign-in').send({ email, password: PASSWORD }).expect(200),
		);
		await http().post('/api/auth/sessions/sign-out-everywhere').set('Cookie', a).expect(204);
		await http().get('/api/me').set('Cookie', a).expect(401);
		await http().get('/api/me').set('Cookie', b).expect(401);
	});

	it("can't revoke another user's session", async () => {
		const alice = await signUp();
		const bob = await signUp();
		const bobs = await http().get('/api/auth/sessions').set('Cookie', bob.cookie).expect(200);
		await http()
			.delete(`/api/auth/sessions/${bobs.body[0].id}`)
			.set('Cookie', alice.cookie)
			.expect(404);
		await http().get('/api/me').set('Cookie', bob.cookie).expect(200);
	});

	describe('account deletion', () => {
		async function signUpVerified() {
			const account = await signUp();
			const token = tokenFromLastMail(account.email);
			await http().post('/api/auth/verify-email').send({ token }).expect(204);
			return account;
		}

		const requestDeletion = (cookie: string, password = PASSWORD) =>
			http().delete('/api/me').set('Cookie', cookie).send({ password });

		const confirm = (token: string) => http().post('/api/me/confirm-deletion').send({ token });

		async function deletionToken({ email, cookie }: { email: string; cookie: string }) {
			const res = await requestDeletion(cookie).expect(200);
			expect(res.body).toEqual({ outcome: 'link-sent' });
			return tokenFromLastMail(email, '/delete-account');
		}

		async function expectGone(userId: string) {
			for (const [table, column] of [
				['users', 'id'],
				['sessions', 'user_id'],
				['email_tokens', 'user_id'],
			]) {
				const [row] = await em
					.getConnection()
					.execute(`select count(*)::int as n from ${table} where ${column} = ?`, [userId]);
				expect(row.n, table).toBe(0);
			}
		}

		it('needs the password', async () => {
			const { cookie } = await signUpVerified();
			const res = await requestDeletion(cookie, 'wrong-password').expect(403);
			expect(res.body.code).toBe('INVALID_PASSWORD');
			await http().get('/api/me').set('Cookie', cookie).expect(200);
		});

		it('verified: only the emailed link deletes, from any browser and once', async () => {
			const account = await signUpVerified();
			const token = await deletionToken(account);
			await http().get('/api/me').set('Cookie', account.cookie).expect(200);

			await confirm(token).expect(204);
			await http().get('/api/me').set('Cookie', account.cookie).expect(401);
			await http()
				.post('/api/auth/sign-in')
				.send({ email: account.email, password: PASSWORD })
				.expect(401);
			await expectGone(account.user.id);

			const reused = await confirm(token).expect(400);
			expect(reused.body.code).toBe('INVALID_TOKEN');
		});

		it('unverified: the password deletes at once, without an email', async () => {
			const { email, cookie, user } = await signUp();
			const mails = mailer.sent.filter((m) => m.to === email).length;
			const res = await requestDeletion(cookie).expect(200);
			expect(res.body).toEqual({ outcome: 'deleted' });
			expect(mailer.sent.filter((m) => m.to === email)).toHaveLength(mails);
			await http().get('/api/me').set('Cookie', cookie).expect(401);
			await expectGone(user.id);
		});

		it('refuses a replaced link and an expired one', async () => {
			const account = await signUpVerified();
			const first = await deletionToken(account);
			const second = await deletionToken(account);
			await confirm(first).expect(400);

			await em
				.getConnection()
				.execute(`update email_tokens set expires_at = now() where user_id = ?`, [account.user.id]);
			await confirm(second).expect(400);
			await http().get('/api/me').set('Cookie', account.cookie).expect(200);
		});

		it('refuses a link sent to an address the account no longer has', async () => {
			const account = await signUpVerified();
			const token = await deletionToken(account);
			await em
				.getConnection()
				.execute('update users set email = ? where id = ?', [newEmail(), account.user.id]);
			await confirm(token).expect(400);
			await http().get('/api/me').set('Cookie', account.cookie).expect(200);
		});

		it("verification and deletion links can't stand in for each other", async () => {
			const unverified = await signUp();
			await confirm(tokenFromLastMail(unverified.email)).expect(400);
			await http().get('/api/me').set('Cookie', unverified.cookie).expect(200);

			const token = await deletionToken(await signUpVerified());
			await http().post('/api/auth/verify-email').send({ token }).expect(400);
			await confirm(token).expect(204);
		});
	});
});
