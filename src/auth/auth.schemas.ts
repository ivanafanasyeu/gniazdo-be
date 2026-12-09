import { z } from 'zod';

export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.pipe(z.email().max(254))
	.meta({ format: 'email' });

export const signUpSchema = z
	.object({
		email: emailSchema,
		// Length rules at sign-up only, so passwords set under older rules still sign in.
		password: z.string().min(8).max(128),
		language: z
			.string()
			.regex(/^[a-z]{2}(-[A-Z]{2})?$/)
			.optional(),
	})
	.meta({ id: 'SignUpRequest' });
export type SignUp = z.infer<typeof signUpSchema>;

export const signInSchema = z
	.object({
		email: emailSchema,
		password: z.string().min(1).max(1024),
	})
	.meta({ id: 'SignInRequest' });
export type SignIn = z.infer<typeof signInSchema>;

export const verifyEmailSchema = z
	.object({ token: z.string().min(1).max(512) })
	.meta({ id: 'VerifyEmailRequest' });
export type VerifyEmail = z.infer<typeof verifyEmailSchema>;

export const passwordConfirmationSchema = z
	.object({ password: z.string().min(1).max(1024) })
	.meta({ id: 'PasswordConfirmationRequest' });
export type PasswordConfirmation = z.infer<typeof passwordConfirmationSchema>;
