import { parseSearchQuery } from './search-query.js';

describe('parseSearchQuery', () => {
	it.each([
		['Złota 44, 00-120 Warszawa', ['Złota', '44', '00-120', 'Warszawa'], ['44']],
		['ul. Długa 5A', ['Długa', '5A'], ['5a']],
		['ulica Rynek 5/7', ['Rynek', '5/7'], ['5/7']],
		['Ulanowska 3', ['Ulanowska', '3'], ['3']],
		['ul.', ['ul'], []],
		[' ., ', [], []],
	])('%s', (text, words, houseNumbers) => {
		expect(parseSearchQuery(text)).toEqual({ words, houseNumbers });
	});
});
