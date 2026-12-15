/** Poland at launch, the EU shortly after (docs/product.md). */
export const SUPPORTED_COUNTRIES = ['PL'] as const;
export type SupportedCountry = (typeof SUPPORTED_COUNTRIES)[number];

export function isSupportedCountry(code: string): code is SupportedCountry {
	return (SUPPORTED_COUNTRIES as readonly string[]).includes(code);
}
