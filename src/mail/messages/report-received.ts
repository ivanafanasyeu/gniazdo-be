import type { Language } from '../../users/languages.js';
import type { MailText } from './format.js';

interface Params {
	address: string;
}

const texts: Record<Language, (p: Params) => MailText> = {
	en: (p) => ({
		subject: 'We received your report — gniazdo',
		text: [
			`Thank you. We received your report about a review of ${p.address}.`,
			'We will look at it and email you our decision.',
			'',
			'We never tell the review’s author who reported it.',
		].join('\n'),
	}),
	pl: (p) => ({
		subject: 'Otrzymaliśmy Twoje zgłoszenie — gniazdo',
		text: [
			`Dziękujemy. Otrzymaliśmy Twoje zgłoszenie dotyczące opinii o budynku ${p.address}.`,
			'Sprawdzimy je i prześlemy Ci naszą decyzję e-mailem.',
			'',
			'Nigdy nie informujemy autora opinii, kto ją zgłosił.',
		].join('\n'),
	}),
	uk: (p) => ({
		subject: 'Ми отримали вашу скаргу — gniazdo',
		text: [
			`Дякуємо. Ми отримали вашу скаргу на відгук про будинок ${p.address}.`,
			'Ми розглянемо її та надішлемо вам наше рішення електронною поштою.',
			'',
			'Ми ніколи не повідомляємо авторові відгуку, хто на нього поскаржився.',
		].join('\n'),
	}),
	be: (p) => ({
		subject: 'Мы атрымалі вашу скаргу — gniazdo',
		text: [
			`Дзякуй. Мы атрымалі вашу скаргу на водгук пра будынак ${p.address}.`,
			'Мы разгледзім яе і дашлём вам наша рашэнне па электроннай пошце.',
			'',
			'Мы ніколі не паведамляем аўтару водгуку, хто на яго паскардзіўся.',
		].join('\n'),
	}),
};

export function reportReceivedMessage(language: Language, params: Params): MailText {
	return texts[language](params);
}
