import { z } from 'zod';

import { languageSchema } from '../users/languages.js';

export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.pipe(z.email().max(254))
	.meta({ format: 'email' });

/** For choosing a password only: sign-in must keep accepting ones set under older rules. */
export const newPasswordSchema = z
	.string()
	// Code points, as in JSON Schema and NIST SP 800-63B; Zod's min() and max() count UTF-16 units.
	.refine((v) => [...v].length >= 15, 'Needs at least 15 characters')
	.refine((v) => [...v].length <= 128, 'Must be at most 128 characters')
	.meta({ minLength: 15, maxLength: 128 });

export const signUpSchema = z
	.object({
		email: emailSchema,
		password: newPasswordSchema,
		language: languageSchema
			.optional()
			.meta({ description: 'Emails and their links use it. Default `en`.' }),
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

export const forgotPasswordSchema = z
	.object({ email: emailSchema })
	.meta({ id: 'ForgotPasswordRequest' });
export type ForgotPassword = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
	.object({ token: z.string().min(1).max(512), password: newPasswordSchema })
	.meta({ id: 'ResetPasswordRequest' });
export type ResetPassword = z.infer<typeof resetPasswordSchema>;

export const passwordConfirmationSchema = z
	.object({ password: z.string().min(1).max(1024) })
	.meta({ id: 'PasswordConfirmationRequest' });
export type PasswordConfirmation = z.infer<typeof passwordConfirmationSchema>;

export const accountDeletionSchema = z
	.object({
		outcome: z.enum(['link-sent', 'deleted']).meta({
			description:
				'link-sent: confirm with the emailed link. deleted: the email was never verified, so the account is already gone.',
		}),
	})
	.meta({ id: 'AccountDeletion' });
export type AccountDeletion = z.infer<typeof accountDeletionSchema>;

export const confirmDeletionSchema = z
	.object({ token: z.string().min(1).max(512) })
	.meta({ id: 'ConfirmDeletionRequest' });
export type ConfirmDeletion = z.infer<typeof confirmDeletionSchema>;
