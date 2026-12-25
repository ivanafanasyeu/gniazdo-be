import type { Language } from '../../users/languages.js';
import type { MailText } from './format.js';

interface Params {
	address: string;
	removed: boolean;
	statement: string;
}

const texts: Record<Language, (p: Params) => MailText> = {
	en: (p) => ({
		subject: 'Decision on your report — gniazdo',
		text: [
			p.removed
				? `We have removed the review of ${p.address} that you reported.`
				: `We looked at the review of ${p.address} that you reported and decided to keep it online.`,
			'',
			'Reason:',
			p.statement,
			'',
			'If you disagree, reply to this email. You can also take the matter to court.',
		].join('\n'),
	}),
	pl: (p) => ({
		subject: 'Decyzja w sprawie Twojego zgłoszenia — gniazdo',
		text: [
			p.removed
				? `Usunęliśmy zgłoszoną przez Ciebie opinię o budynku ${p.address}.`
				: `Sprawdziliśmy zgłoszoną przez Ciebie opinię o budynku ${p.address} i postanowiliśmy jej nie usuwać.`,
			'',
			'Uzasadnienie:',
			p.statement,
			'',
			'Jeśli się z tym nie zgadzasz, odpowiedz na tego e-maila. Możesz też dochodzić swoich praw przed sądem.',
		].join('\n'),
	}),
	uk: (p) => ({
		subject: 'Рішення щодо вашої скарги — gniazdo',
		text: [
			p.removed
				? `Ми видалили відгук про будинок ${p.address}, на який ви поскаржилися.`
				: `Ми розглянули відгук про будинок ${p.address}, на який ви поскаржилися, і вирішили його залишити.`,
			'',
			'Обґрунтування:',
			p.statement,
			'',
			'Якщо ви не згодні, дайте відповідь на цей лист. Ви також можете звернутися до суду.',
		].join('\n'),
	}),
	be: (p) => ({
		subject: 'Рашэнне па вашай скарзе — gniazdo',
		text: [
			p.removed
				? `Мы выдалілі водгук пра будынак ${p.address}, на які вы паскардзіліся.`
				: `Мы разгледзелі водгук пра будынак ${p.address}, на які вы паскардзіліся, і вырашылі яго пакінуць.`,
			'',
			'Абгрунтаванне:',
			p.statement,
			'',
			'Калі вы не згодныя, адкажыце на гэты ліст. Вы таксама можаце звярнуцца ў суд.',
		].join('\n'),
	}),
};

export function reportDecisionMessage(language: Language, params: Params): MailText {
	return texts[language](params);
}
