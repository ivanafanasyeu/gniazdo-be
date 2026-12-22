import { formatDays, formatExpiry } from './format.js';

describe('formatDays', () => {
	it('uses the plural form of each language', () => {
		expect(formatDays(7, 'en')).toBe('7 days');
		expect(formatDays(7, 'pl')).toBe('7 dni');
		expect(formatDays(7, 'uk')).toBe('7 днів');
		expect(formatDays(7, 'be')).toBe('7 дзён');
		expect(formatDays(3, 'uk')).toBe('3 дні');
		expect(formatDays(1, 'pl')).toBe('1 dzień');
	});
});

describe('formatExpiry', () => {
	it('writes the date in the language, in UTC', () => {
		const date = new Date('2026-12-22T14:05:00Z');
		expect(formatExpiry(date, 'pl')).toMatch(/^22 grudnia 2026.*14:05 UTC$/);
		expect(formatExpiry(date, 'be')).toMatch(/снежня 2026.*14:05 UTC$/);
	});
});
