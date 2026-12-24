import { CommonPasswords, normalizePassword } from './common-passwords.js';

describe('CommonPasswords', () => {
	const list = new CommonPasswords();

	it('finds a leaked password whatever its case and spacing', () => {
		expect(list.has('correcthorsebatterystaple')).toBe(true);
		expect(list.has('Correct Horse Battery Staple')).toBe(true);
	});

	it('lets an uncommon one through', () => {
		expect(list.has('river lamp moss quietly')).toBe(false);
		expect(list.has('жоўтая жаба ў лесе')).toBe(false);
	});

	it('normalizes like the stored list', () => {
		expect(normalizePassword(' A b\tC ')).toBe('abc');
	});
});
