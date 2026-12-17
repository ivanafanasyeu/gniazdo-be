import { newPasswordSchema, signInSchema } from './auth.schemas.js';

const accepts = (password: string) => newPasswordSchema.safeParse(password).success;

describe('newPasswordSchema', () => {
	it('accepts 15 to 128 characters of any kind', () => {
		expect(accepts('river lamp moss')).toBe(true);
		expect(accepts('жоўтая жаба ў лесе')).toBe(true);
		expect(accepts('a'.repeat(128))).toBe(true);
	});

	it('refuses 14 and 129 characters', () => {
		expect(accepts('river lamp mos')).toBe(false);
		expect(accepts('a'.repeat(129))).toBe(false);
	});

	it('counts an emoji as one character', () => {
		expect(accepts('🐸'.repeat(8))).toBe(false);
		expect(accepts('🐸'.repeat(128))).toBe(true);
	});
});

it('sign-in accepts a password set under older rules', () => {
	expect(signInSchema.safeParse({ email: 'a@b.pl', password: 'oldpass8' }).success).toBe(true);
});
