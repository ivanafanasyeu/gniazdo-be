import type { Language } from '../../users/languages.js';

export interface MailText {
	subject: string;
	text: string;
}

/** Times are in UTC because the account has no time zone. */
export function formatExpiry(date: Date, language: Language): string {
	const formatted = new Intl.DateTimeFormat(language, {
		dateStyle: 'long',
		timeStyle: 'short',
		timeZone: 'UTC',
	}).format(date);
	return `${formatted} UTC`;
}

const DAY_FORMS: Record<Language, Partial<Record<Intl.LDMLPluralRule, string>>> = {
	en: { one: 'day', other: 'days' },
	pl: { one: 'dzień', few: 'dni', many: 'dni', other: 'dnia' },
	uk: { one: 'день', few: 'дні', many: 'днів', other: 'дня' },
	be: { one: 'дзень', few: 'дні', many: 'дзён', other: 'дня' },
};

export function formatDays(count: number, language: Language): string {
	const rule = new Intl.PluralRules(language).select(count);
	return `${count} ${DAY_FORMS[language][rule] ?? DAY_FORMS[language].other}`;
}
