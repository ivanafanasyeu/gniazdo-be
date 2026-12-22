import { toLanguage } from './languages.js';

describe('toLanguage', () => {
	it('keeps a supported language', () => {
		expect(toLanguage('pl')).toBe('pl');
		expect(toLanguage('be')).toBe('be');
	});

	it('falls back to English for anything else', () => {
		expect(toLanguage('pl-PL')).toBe('en');
		expect(toLanguage('de')).toBe('en');
		expect(toLanguage('')).toBe('en');
	});
});
