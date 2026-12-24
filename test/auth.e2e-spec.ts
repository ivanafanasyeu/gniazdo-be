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

	function tokenFromLastMail(email: string, path = '/verify-email', language = 'en'): string {
		const mail = mailer.lastTo(email);
		expect(mail, `mail to ${email}`).toBeDefined();
		const url = new URL(/https?:\/\/\S+/.exec(mail!.text)![0]);
		expect(url.origin + url.pathname).toBe(`http://localhost:4321/${language}${path}`);
		return url.searchParams.get('token')!;
	}

	async function signUp(email = newEmail(), language?: string) {
		const res = await http()
			.post('/api/auth/sign-up')
			.send({ email, password: PASSWORD, language })
			.expect(201);
		return { email, cookie: cookieOf(res), user: res.body };
	}

	async function signUpVerified(language?: string) {
		const account = await signUp(newEmail(), language);
		const token = tokenFromLastMail(account.email, '/verify-email', language);
		await http().post('/api/auth/verify-email').send({ token }).expect(204);
		return account;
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

	describe('language', () => {
		it('the verification email uses the language chosen at sign-up', async () => {
			const { email, user } = await signUp(newEmail(), 'pl');
			expect(user.language).toBe('pl');
			expect(mailer.lastTo(email)!.subject).toBe('Potwierdź swój adres e-mail — gniazdo');
			tokenFromLastMail(email, '/verify-email', 'pl');
		});

		it('sign-up refuses a language the site has no pages in', async () => {
			const res = await http()
				.post('/api/auth/sign-up')
				.send({ email: newEmail(), password: PASSWORD, language: 'de' })
				.expect(400);
			expect(res.body.details.map((d: { path: string }) => d.path)).toEqual(['language']);
		});

		it('PATCH /api/me changes the language of later emails', async () => {
			const { email, cookie } = await signUp();
			const res = await http()
				.patch('/api/me')
				.set('Cookie', cookie)
				.send({ language: 'uk' })
				.expect(200);
			expect(res.body.language).toBe('uk');
			await http()
				.get('/api/me')
				.set('Cookie', cookie)
				.expect(200)
				.expect((r) => {
					expect(r.body.language).toBe('uk');
				});

			await http().post('/api/auth/verify-email/resend').set('Cookie', cookie).expect(204);
			expect(mailer.lastTo(email)!.subject).toBe('Підтвердьте адресу електронної пошти — gniazdo');
			tokenFromLastMail(email, '/verify-email', 'uk');
		});

		it('PATCH /api/me validates the body and needs a session', async () => {
			const { cookie } = await signUp();
			const res = await http()
				.patch('/api/me')
				.set('Cookie', cookie)
				.send({ language: 'de' })
				.expect(400);
			expect(res.body.code).toBe('VALIDATION_FAILED');
			await http().patch('/api/me').send({ language: 'pl' }).expect(401);
		});

		it('an old stored value outside the list gets English emails', async () => {
			const { email, cookie, user } = await signUp();
			await em
				.getConnection()
				.execute(`update users set language = 'pl-PL' where id = ?`, [user.id]);
			const me = await http().get('/api/me').set('Cookie', cookie).expect(200);
			expect(me.body.language).toBe('en');
			await http().post('/api/auth/verify-email/resend').set('Cookie', cookie).expect(204);
			tokenFromLastMail(email, '/verify-email', 'en');
		});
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

	it('sign-up refuses a leaked password, before saying whether the email is taken', async () => {
		const { email } = await signUp();
		const res = await http()
			.post('/api/auth/sign-up')
			.send({ email, password: 'Correct Horse Battery Staple' })
			.expect(400);
		expect(res.body.code).toBe('PASSWORD_TOO_COMMON');
		expect(res.body.details).toEqual([{ path: 'password', message: expect.any(String) }]);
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

		it("is emailed in the account's language", async () => {
			const account = await signUpVerified('be');
			await requestDeletion(account.cookie).expect(200);
			expect(mailer.lastTo(account.email)!.subject).toBe(
				'Пацвердзіце выдаленне ўліковага запісу — gniazdo',
			);
			const token = tokenFromLastMail(account.email, '/delete-account', 'be');
			await confirm(token).expect(204);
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

	describe('password reset', () => {
		const NEW_PASSWORD = 'a brand new passphrase';

		const forgot = (email: string) => http().post('/api/auth/forgot-password').send({ email });

		const reset = (token: string, password = NEW_PASSWORD) =>
			http().post('/api/auth/reset-password').send({ token, password });

		const signIn = (email: string, password: string) =>
			http().post('/api/auth/sign-in').send({ email, password });

		const mailsTo = (email: string) => mailer.sent.filter((m) => m.to === email).length;

		/** The mail goes out after the answer. */
		async function resetToken(email: string, typed = email) {
			const before = mailsTo(email);
			await forgot(typed).expect(204);
			await vi.waitFor(() => expect(mailsTo(email)).toBe(before + 1));
			return tokenFromLastMail(email, '/reset-password');
		}

		async function expectRefused(token: string) {
			const res = await reset(token).expect(400);
			expect(res.body.code).toBe('INVALID_TOKEN');
		}

		it('refuses a leaked password and keeps the link usable', async () => {
			const { email } = await signUpVerified();
			const token = await resetToken(email);
			const res = await reset(token, 'correcthorsebatterystaple').expect(400);
			expect(res.body.code).toBe('PASSWORD_TOO_COMMON');
			await reset(token).expect(204);
		});

		it('sets the new password, signs out every session and works once', async () => {
			const { email, cookie } = await signUpVerified();
			const token = await resetToken(email, ` ${email.toUpperCase()} `);
			await http().get('/api/me').set('Cookie', cookie).expect(200);

			const res = await reset(token).expect(204);
			expect(res.headers['set-cookie']).toBeUndefined();
			await http().get('/api/me').set('Cookie', cookie).expect(401);
			await signIn(email, PASSWORD).expect(401);
			await signIn(email, NEW_PASSWORD).expect(200);

			await expectRefused(token);
		});

		it("is emailed in the account's language", async () => {
			const { email } = await signUpVerified('pl');
			const before = mailsTo(email);
			await forgot(email).expect(204);
			await vi.waitFor(() => expect(mailsTo(email)).toBe(before + 1));
			expect(mailer.lastTo(email)!.subject).toBe('Zmień hasło — gniazdo');
			await reset(tokenFromLastMail(email, '/reset-password', 'pl')).expect(204);
		});

		it('answers an unknown address the same way and sends nothing', async () => {
			const unknown = newEmail();
			const { email } = await signUp();
			const res = await forgot(unknown).expect(204);
			expect(res.text).toBe('');
			// Requested later, so once it arrives the unknown one has been handled.
			await resetToken(email);
			expect(mailsTo(unknown)).toBe(0);
		});

		it('a refused password leaves the link working', async () => {
			const { email } = await signUpVerified();
			const token = await resetToken(email);
			const res = await reset(token, 'too short').expect(400);
			expect(res.body.code).toBe('VALIDATION_FAILED');
			await reset(token).expect(204);
		});

		it('a new request keeps earlier links; a reset cancels the others', async () => {
			const { email } = await signUpVerified();
			const first = await resetToken(email);
			const second = await resetToken(email);
			await reset(first).expect(204);
			await expectRefused(second);
		});

		it('refuses an expired link', async () => {
			const { email, user } = await signUpVerified();
			const token = await resetToken(email);
			await em
				.getConnection()
				.execute('update email_tokens set expires_at = now() where user_id = ?', [user.id]);
			await expectRefused(token);
			await signIn(email, PASSWORD).expect(200);
		});

		it('refuses a link sent to an address the account no longer has', async () => {
			const { email, user } = await signUpVerified();
			const token = await resetToken(email);
			const changed = newEmail();
			await em
				.getConnection()
				.execute('update users set email = ? where id = ?', [changed, user.id]);
			await expectRefused(token);
			await signIn(changed, PASSWORD).expect(200);
		});

		it('cancels a pending account deletion', async () => {
			const { email, cookie } = await signUpVerified();
			await http().delete('/api/me').set('Cookie', cookie).send({ password: PASSWORD }).expect(200);
			const deletion = tokenFromLastMail(email, '/delete-account');
			await reset(await resetToken(email)).expect(204);
			await http().post('/api/me/confirm-deletion').send({ token: deletion }).expect(400);
			await signIn(email, NEW_PASSWORD).expect(200);
		});

		it('verifies the email: the link proved the mailbox', async () => {
			const { email } = await signUp();
			await reset(await resetToken(email)).expect(204);
			const res = await signIn(email, NEW_PASSWORD).expect(200);
			expect(res.body.emailVerified).toBe(true);
		});

		it("links for other purposes can't stand in for a reset link, or the reverse", async () => {
			const { email, cookie } = await signUp();
			const verification = tokenFromLastMail(email);
			await expectRefused(verification);
			const token = await resetToken(email);
			await http().post('/api/auth/verify-email').send({ token }).expect(400);
			await http().post('/api/me/confirm-deletion').send({ token }).expect(400);

			await http().post('/api/auth/verify-email').send({ token: verification }).expect(204);
			await http().delete('/api/me').set('Cookie', cookie).send({ password: PASSWORD }).expect(200);
			await expectRefused(tokenFromLastMail(email, '/delete-account'));
			await reset(token).expect(204);
		});
	});
});
