const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Per visitor address and per route. Routes that send mail or check a password get their own,
 * lower limit (TODO G13, docs/architecture.md#rate-limiting).
 */
export const DEFAULT_LIMIT = { limit: 300, ttl: MINUTE };

const limit = (count: number, ttl: number) => ({ default: { limit: count, ttl } });

export const RATE_LIMITS = {
	signIn: limit(20, 15 * MINUTE),
	signUp: limit(10, HOUR),
	/** Each one sends mail. */
	sendsMail: limit(5, HOUR),
	resetPassword: limit(10, 15 * MINUTE),
	/** Password check and a mail (DELETE /api/me). */
	deleteAccount: limit(5, HOUR),
	postReview: limit(20, HOUR),
	/** Can send mail to an address the visitor types in. */
	report: limit(10, HOUR),
	/** Can reach the geocoder, which has its own limits (decisions/0012). */
	geocoder: limit(60, MINUTE),
};
