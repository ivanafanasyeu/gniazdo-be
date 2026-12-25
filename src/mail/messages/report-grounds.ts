import type { ReportReason } from '../../reports/report.entity.js';
import type { Language } from '../../users/languages.js';

export const GROUND_LABELS: Record<Language, Record<ReportReason, string>> = {
	en: {
		personal_data: 'It contains personal data of another person.',
		defamation: 'It contains statements that may unlawfully harm someone’s reputation.',
		fake: 'It does not describe a real experience of living in the building.',
		spam: 'It is spam or advertising.',
		other: 'It breaks the site’s rules.',
	},
	pl: {
		personal_data: 'Zawiera dane osobowe innej osoby.',
		defamation: 'Zawiera twierdzenia, które mogą bezprawnie naruszać czyjeś dobre imię.',
		fake: 'Nie opisuje rzeczywistego doświadczenia mieszkania w budynku.',
		spam: 'To spam lub reklama.',
		other: 'Narusza zasady serwisu.',
	},
	uk: {
		personal_data: 'Містить персональні дані іншої особи.',
		defamation: 'Містить твердження, які можуть незаконно шкодити чиїйсь репутації.',
		fake: 'Не описує реального досвіду проживання в будинку.',
		spam: 'Це спам або реклама.',
		other: 'Порушує правила сайту.',
	},
	be: {
		personal_data: 'Утрымлівае асабістыя даныя іншай асобы.',
		defamation: 'Утрымлівае сцверджанні, якія могуць незаконна шкодзіць чыёйсьці рэпутацыі.',
		fake: 'Не апісвае рэальнага досведу пражывання ў будынку.',
		spam: 'Гэта спам або рэклама.',
		other: 'Парушае правілы сайта.',
	},
};
