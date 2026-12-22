import type { Language } from '../../users/languages.js';
import { formatDays, formatExpiry, type MailText } from './format.js';

interface Params {
	url: string;
	expiresAt: Date;
	unverifiedAccountDays: number;
}

const texts: Record<Language, (p: Params & { expires: string; days: string }) => MailText> = {
	en: (p) => ({
		subject: 'Confirm your email address — gniazdo',
		text: [
			'Confirm your email address to start posting reviews on gniazdo:',
			'',
			p.url,
			'',
			`The link works once and expires on ${p.expires}.`,
			`Accounts that aren't confirmed within ${p.days} of sign-up are deleted.`,
			'If you did not create an account, ignore this email.',
		].join('\n'),
	}),
	pl: (p) => ({
		subject: 'Potwierdź swój adres e-mail — gniazdo',
		text: [
			'Potwierdź swój adres e-mail, aby zacząć publikować opinie w gniazdo:',
			'',
			p.url,
			'',
			`Link działa jeden raz i wygasa ${p.expires}.`,
			`Konta niepotwierdzone w ciągu ${p.days} od rejestracji są usuwane.`,
			'Jeśli nie zakładasz konta w gniazdo, zignoruj tę wiadomość.',
		].join('\n'),
	}),
	uk: (p) => ({
		subject: 'Підтвердьте адресу електронної пошти — gniazdo',
		text: [
			'Підтвердьте адресу електронної пошти, щоб почати публікувати відгуки на gniazdo:',
			'',
			p.url,
			'',
			`Посилання діє один раз, до ${p.expires}.`,
			`Облікові записи, не підтверджені протягом ${p.days} після реєстрації, видаляються.`,
			'Якщо ви не створювали обліковий запис, не зважайте на цей лист.',
		].join('\n'),
	}),
	be: (p) => ({
		subject: 'Пацвердзіце адрас электроннай пошты — gniazdo',
		text: [
			'Пацвердзіце адрас электроннай пошты, каб пачаць публікаваць водгукі на gniazdo:',
			'',
			p.url,
			'',
			`Спасылка дзейнічае адзін раз, да ${p.expires}.`,
			`Уліковыя запісы, не пацверджаныя на працягу ${p.days} пасля рэгістрацыі, выдаляюцца.`,
			'Калі вы не стваралі ўліковы запіс, не звяртайце ўвагі на гэты ліст.',
		].join('\n'),
	}),
};

export function verifyEmailMessage(language: Language, params: Params): MailText {
	return texts[language]({
		...params,
		expires: formatExpiry(params.expiresAt, language),
		days: formatDays(params.unverifiedAccountDays, language),
	});
}
