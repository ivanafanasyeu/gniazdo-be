/** Never carries the password hash. */
export interface User {
	id: string;
	email: string;
	language: string;
	/** Read by `@Authenticate({ verifiedEmail: true })`. */
	emailVerified: boolean;
	createdAt: Date;
}
