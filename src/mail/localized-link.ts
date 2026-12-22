import type { Language } from '../users/languages.js';

/** The frontend's pages live under `/{language}/`. */
export function localizeLink(url: string, language: Language): string {
	const localized = new URL(url);
	localized.pathname = `/${language}${localized.pathname}`;
	return localized.href;
}
