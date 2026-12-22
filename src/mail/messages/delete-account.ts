import type { Language } from '../../users/languages.js';
import { formatExpiry, type MailText } from './format.js';

interface Params {
	url: string;
	expiresAt: Date;
}

const texts: Record<Language, (p: Params & { expires: string }) => MailText> = {
	en: (p) => ({
		subject: 'Confirm deleting your account — gniazdo',
		text: [
			'Open this link to delete your gniazdo account and all your reviews:',
			'',
			p.url,
			'',
			`This can't be undone. The link works once and expires on ${p.expires}.`,
			'',
			'If you did not ask for this, do not open the link: your account stays as it is.',
			'Someone knows your password, so reset it with "Forgot password?" on the sign-in page.',
			'That also signs out every device and cancels this link.',
		].join('\n'),
	}),
	pl: (p) => ({
		subject: 'Potwierdź usunięcie konta — gniazdo',
		text: [
			'Otwórz ten link, aby usunąć swoje konto w gniazdo i wszystkie swoje opinie:',
			'',
			p.url,
			'',
			`Tego nie da się cofnąć. Link działa jeden raz i wygasa ${p.expires}.`,
			'',
			'Jeśli to nie Ty o to prosisz, nie otwieraj linku: konto pozostanie bez zmian.',
			'Ktoś zna Twoje hasło, więc zmień je przez „Nie pamiętasz hasła?” na stronie logowania.',
			'To wyloguje też wszystkie urządzenia i unieważni ten link.',
		].join('\n'),
	}),
	uk: (p) => ({
		subject: 'Підтвердьте видалення облікового запису — gniazdo',
		text: [
			'Відкрийте це посилання, щоб видалити свій обліковий запис на gniazdo і всі свої відгуки:',
			'',
			p.url,
			'',
			`Це не можна скасувати. Посилання діє один раз, до ${p.expires}.`,
			'',
			'Якщо ви про це не просили, не відкривайте посилання: обліковий запис залишиться як є.',
			'Хтось знає ваш пароль, тож змініть його через «Забули пароль?» на сторінці входу.',
			'Це також завершить сеанси на всіх пристроях і скасує це посилання.',
		].join('\n'),
	}),
	be: (p) => ({
		subject: 'Пацвердзіце выдаленне ўліковага запісу — gniazdo',
		text: [
			'Адкрыйце гэтую спасылку, каб выдаліць свой уліковы запіс на gniazdo і ўсе свае водгукі:',
			'',
			p.url,
			'',
			`Гэта нельга адмяніць. Спасылка дзейнічае адзін раз, да ${p.expires}.`,
			'',
			'Калі вы пра гэта не прасілі, не адкрывайце спасылку: уліковы запіс застанецца як ёсць.',
			'Нехта ведае ваш пароль, таму змяніце яго праз «Забылі пароль?» на старонцы ўваходу.',
			'Гэта таксама завершыць сеансы на ўсіх прыладах і скасуе гэтую спасылку.',
		].join('\n'),
	}),
};

export function deleteAccountMessage(language: Language, params: Params): MailText {
	return texts[language]({ ...params, expires: formatExpiry(params.expiresAt, language) });
}
