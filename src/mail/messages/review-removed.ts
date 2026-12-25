import type { ReportReason } from '../../reports/report.entity.js';
import type { Language } from '../../users/languages.js';
import type { MailText } from './format.js';
import { GROUND_LABELS } from './report-grounds.js';

interface Params {
	address: string;
	ground: ReportReason;
	statement: string;
}

/** The statement of reasons, DSA Art. 17(3): what, why, on what ground, by whom, how to object. */
const texts: Record<Language, (p: Params & { groundLabel: string }) => MailText> = {
	en: (p) => ({
		subject: 'Your review was removed — gniazdo',
		text: [
			`We have removed your review of ${p.address}. Only you can see it now, and it can no longer be edited.`,
			'',
			`Why: ${p.groundLabel}`,
			p.statement,
			'',
			'A person made this decision after the review was reported. No automated system was used.',
			'',
			'You can still delete the review in your account. If you think we are wrong, reply to this email and tell us why: we will look at it again. You can also take the matter to court.',
		].join('\n'),
	}),
	pl: (p) => ({
		subject: 'Twoja opinia została usunięta — gniazdo',
		text: [
			`Usunęliśmy Twoją opinię o budynku ${p.address}. Widzisz ją już tylko Ty i nie można jej edytować.`,
			'',
			`Powód: ${p.groundLabel}`,
			p.statement,
			'',
			'Decyzję podjął człowiek po zgłoszeniu opinii. Nie korzystaliśmy z żadnego systemu automatycznego.',
			'',
			'Nadal możesz usunąć opinię na swoim koncie. Jeśli uważasz, że się mylimy, odpowiedz na tego e-maila i wyjaśnij dlaczego: rozpatrzymy sprawę ponownie. Możesz też dochodzić swoich praw przed sądem.',
		].join('\n'),
	}),
	uk: (p) => ({
		subject: 'Ваш відгук видалено — gniazdo',
		text: [
			`Ми видалили ваш відгук про будинок ${p.address}. Тепер його бачите лише ви, і його більше не можна редагувати.`,
			'',
			`Причина: ${p.groundLabel}`,
			p.statement,
			'',
			'Рішення ухвалила людина після скарги на відгук. Жодна автоматизована система не використовувалася.',
			'',
			'Ви й далі можете видалити відгук у своєму обліковому записі. Якщо ви вважаєте, що ми помилилися, дайте відповідь на цей лист і поясніть чому: ми розглянемо справу ще раз. Ви також можете звернутися до суду.',
		].join('\n'),
	}),
	be: (p) => ({
		subject: 'Ваш водгук выдалены — gniazdo',
		text: [
			`Мы выдалілі ваш водгук пра будынак ${p.address}. Цяпер яго бачыце толькі вы, і яго больш нельга рэдагаваць.`,
			'',
			`Прычына: ${p.groundLabel}`,
			p.statement,
			'',
			'Рашэнне прыняў чалавек пасля скаргі на водгук. Ніякая аўтаматызаваная сістэма не выкарыстоўвалася.',
			'',
			'Вы па-ранейшаму можаце выдаліць водгук у сваім уліковым запісе. Калі вы лічыце, што мы памыліліся, адкажыце на гэты ліст і растлумачце чаму: мы разгледзім справу яшчэ раз. Вы таксама можаце звярнуцца ў суд.',
		].join('\n'),
	}),
};

export function reviewRemovedMessage(language: Language, params: Params): MailText {
	return texts[language]({ ...params, groundLabel: GROUND_LABELS[language][params.ground] });
}
