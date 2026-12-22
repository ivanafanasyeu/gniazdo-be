import { localizeLink } from './localized-link.js';

describe('localizeLink', () => {
	it('puts the language before the path and keeps the query', () => {
		expect(localizeLink('https://gniazdo.example/verify-email?token=a-b_c', 'pl')).toBe(
			'https://gniazdo.example/pl/verify-email?token=a-b_c',
		);
	});
});
