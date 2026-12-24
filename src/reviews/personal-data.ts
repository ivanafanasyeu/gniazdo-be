export const PERSONAL_DATA_KINDS = ['email', 'phone'] as const;
export type PersonalDataKind = (typeof PERSONAL_DATA_KINDS)[number];

export const EMAIL = /[\p{L}\d._%+-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)*\.\p{L}{2,}/u;

const SEP = String.raw`[\s.\-–/]?`;
// 501 234 567 · 22 123 45 67 · (22) 123 45 67, with or without +48 / 0048 / 48.
// An amount of money ("200 000 000 zł") has the same shape.
const POLISH_PHONE = new RegExp(
	String.raw`(?<!\d)(?:(?:\+|00)?48${SEP})?(?:[1-9]\d{2}${SEP}\d{3}${SEP}\d{3}|\(?[1-9]\d\)?${SEP}\d{3}${SEP}\d{2}${SEP}\d{2})(?!\d|\s?(?:zł|pln|eur|€))`,
	'iu',
);
const INTERNATIONAL_PHONE = /(?:\+|(?<!\d)00)[1-9](?:[\s().\-–/]{0,2}\d){7,14}(?!\d)/u;

/** Decides whether a review is held (docs/compliance.md#moderation). Names aren't detected. */
export function findPersonalData(text: string | null | undefined): PersonalDataKind[] {
	if (!text) return [];
	const found: PersonalDataKind[] = [];
	if (EMAIL.test(text)) found.push('email');
	if (POLISH_PHONE.test(text) || INTERNATIONAL_PHONE.test(text)) found.push('phone');
	return found;
}
