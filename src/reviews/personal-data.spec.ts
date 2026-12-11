import { findPersonalData } from './personal-data.js';

describe('findPersonalData', () => {
	it.each(['Pisz na jan.kowalski@example.pl.', 'ANNA+flat@mail.example.com', 'żółw@przykład.pl'])(
		'finds the email in %s',
		(text) => {
			expect(findPersonalData(text)).toEqual(['email']);
		},
	);

	it.each([
		'tel. 501234567',
		'Dzwoń: 501 234 567, 2 piętro',
		'501-234-567',
		'501.234.567',
		'501–234–567',
		'+48 501 234 567',
		'+48501234567',
		'0048 501 234 567',
		'48 501 234 567',
		'administracja 22 123 45 67',
		'(22) 123 45 67',
		'+48 (22) 123-45-67',
		'+49 30 12345678',
		'+380 44 123 45 67',
		'0049 30 12345678',
	])('finds the phone number in %s', (text) => {
		expect(findPersonalData(text)).toEqual(['phone']);
	});

	it.each([
		null,
		undefined,
		'',
		'Złota 44, 00-120 Warszawa',
		'Mieszkałem 2019-2021, potem 2022 2023 2024',
		'od 01.02.2019 do 03.04.2021',
		'01/02/2019-03/04/2021',
		'Czynsz 1 250,50 zł, kaucja 12 500 zł',
		'Mieszkanie za 1 250 000 zł',
		'Inwestycja za 200 000 000 zł',
		'Autobusy 105, 109, 178 i 520',
		'Ocena 4+ 2020',
		'Cisza nocna 22:00-06:00, metraż 54.5 m2',
		'KRS 0000123456',
		'spotkajmy się @ klatka',
	])('finds nothing in %s', (text) => {
		expect(findPersonalData(text)).toEqual([]);
	});

	it('reports both, and stays fast on hostile input', () => {
		expect(findPersonalData('a@b.pl 501234567')).toEqual(['email', 'phone']);
		const start = performance.now();
		for (const part of ['a', '1 ', '+1  ', 'a@a.', 'a@-.', '(1']) {
			findPersonalData(part.repeat(3000).slice(0, 3000));
		}
		expect(performance.now() - start).toBeLessThan(500);
	});
});
