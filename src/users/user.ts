import type { Language } from './languages.js';

/** Never carries the password hash. */
export interface User {
	id: string;
	email: string;
	language: Language;
	/** Read by `@Authenticate({ verifiedEmail: true })`. */
	emailVerified: boolean;
	createdAt: Date;
}
