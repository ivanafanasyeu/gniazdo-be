import { z } from 'zod';

/** The frontend's locales (`../gniazdo-fe/src/i18n/locales.ts`). */
export const LANGUAGES = ['en', 'pl', 'uk', 'be'] as const;
export type Language = (typeof LANGUAGES)[number];

export const languageSchema = z.enum(LANGUAGES);

export function isLanguage(value: string): value is Language {
	return (LANGUAGES as readonly string[]).includes(value);
}

/** Sign-up accepted any `xx` or `xx-XX` before the list was fixed, so stored values may be outside it. */
export function toLanguage(stored: string): Language {
	return isLanguage(stored) ? stored : 'en';
}
