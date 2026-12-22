import type { Language } from '../../users/languages.js';
import { formatExpiry, type MailText } from './format.js';

interface Params {
	url: string;
	expiresAt: Date;
}

const texts: Record<Language, (p: Params & { expires: string }) => MailText> = {
	en: (p) => ({
		subject: 'Reset your password — gniazdo',
		text: [
			'Open this link to choose a new password for your gniazdo account:',
			'',
			p.url,
			'',
			`The link works once and expires on ${p.expires}.`,
			'A new password signs you out on every device.',
			'',
			'If you did not ask for this, ignore this email: your password stays as it is.',
		].join('\n'),
	}),
	pl: (p) => ({
		subject: 'Zmień hasło — gniazdo',
		text: [
			'Otwórz ten link, aby ustawić nowe hasło do konta w gniazdo:',
			'',
			p.url,
			'',
			`Link działa jeden raz i wygasa ${p.expires}.`,
			'Nowe hasło wyloguje Cię na wszystkich urządzeniach.',
			'',
			'Jeśli to nie Ty o to prosisz, zignoruj tę wiadomość: hasło się nie zmieni.',
		].join('\n'),
	}),
	uk: (p) => ({
		subject: 'Скидання пароля — gniazdo',
		text: [
			'Відкрийте це посилання, щоб вибрати новий пароль для облікового запису на gniazdo:',
			'',
			p.url,
			'',
			`Посилання діє один раз, до ${p.expires}.`,
			'Новий пароль завершить сеанси на всіх пристроях.',
			'',
			'Якщо ви про це не просили, не зважайте на цей лист: пароль залишиться тим самим.',
		].join('\n'),
	}),
	be: (p) => ({
		subject: 'Скід пароля — gniazdo',
		text: [
			'Адкрыйце гэтую спасылку, каб выбраць новы пароль для ўліковага запісу на gniazdo:',
			'',
			p.url,
			'',
			`Спасылка дзейнічае адзін раз, да ${p.expires}.`,
			'Новы пароль завершыць сеансы на ўсіх прыладах.',
			'',
			'Калі вы пра гэта не прасілі, не звяртайце ўвагі на гэты ліст: пароль застанецца ранейшым.',
		].join('\n'),
	}),
};

export function resetPasswordMessage(language: Language, params: Params): MailText {
	return texts[language]({ ...params, expires: formatExpiry(params.expiresAt, language) });
}
