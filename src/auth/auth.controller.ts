import {
	CurrentUser,
	EmailVerificationService,
	PasswordResetService,
	SignInService,
} from '@nestjs/authentication';
import {
	BadRequestException,
	Body,
	Controller,
	HttpCode,
	Post,
	UnauthorizedException,
} from '@nestjs/common';
import {
	ApiCreatedResponse,
	ApiNoContentResponse,
	ApiOkResponse,
	ApiOperation,
	ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { ApiErrorResponses } from '../errors/api-error-responses.js';
import type { ErrorPayload } from '../errors/error-response.js';
import { RATE_LIMITS } from '../rate-limit/limits.js';
import type { User } from '../users/user.js';
import { toUserResponse, type UserResponse, userResponseSchema } from '../users/user.schemas.js';
import {
	type ForgotPassword,
	forgotPasswordSchema,
	type ResetPassword,
	resetPasswordSchema,
	type SignIn,
	signInSchema,
	type SignUp,
	signUpSchema,
	type VerifyEmail,
	verifyEmailSchema,
} from './auth.schemas.js';
import { CommonPasswords } from './common-passwords.js';
import { CredentialsService } from './credentials.service.js';
import { Public } from './public.decorator.js';

/** A separate code, because the frontend can't check the list itself. */
function passwordTooCommon(): BadRequestException {
	const payload: ErrorPayload = {
		message: 'This password is on a list of leaked passwords',
		code: 'PASSWORD_TOO_COMMON',
		details: [{ path: 'password', message: 'On a list of leaked passwords' }],
	};
	return new BadRequestException(payload);
}

function invalidToken(): BadRequestException {
	const payload: ErrorPayload = {
		message: 'The link is invalid, used or expired',
		code: 'INVALID_TOKEN',
	};
	return new BadRequestException(payload);
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
	constructor(
		private readonly credentials: CredentialsService,
		private readonly signInService: SignInService,
		private readonly emailVerification: EmailVerificationService,
		private readonly passwordReset: PasswordResetService,
		private readonly commonPasswords: CommonPasswords,
	) {}

	@Public()
	@Throttle(RATE_LIMITS.signUp)
	@Post('sign-up')
	@ApiOperation({ summary: 'Create an account, sign in and email a verification link' })
	@ApiCreatedResponse({
		standardSchema: userResponseSchema,
		description: 'Sets the session cookie',
	})
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED or PASSWORD_TOO_COMMON',
		403: 'Sign-up from another site',
		409: 'EMAIL_TAKEN',
	})
	async signUp(@Body({ schema: signUpSchema }) body: SignUp): Promise<UserResponse> {
		// Before the email check, so the answer doesn't say whether the email has an account.
		if (this.commonPasswords.has(body.password)) throw passwordTooCommon();
		const user = await this.credentials.register(body);
		await this.signInService.signIn(user.id, { method: 'password' });
		await this.emailVerification.send(user);
		return toUserResponse(user);
	}

	@Public()
	@Throttle(RATE_LIMITS.signIn)
	@Post('sign-in')
	@HttpCode(200)
	@ApiOperation({ summary: 'Sign in with email and password' })
	@ApiOkResponse({ standardSchema: userResponseSchema, description: 'Sets the session cookie' })
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED',
		401: 'INVALID_CREDENTIALS (same for an unknown email and a wrong password)',
		403: 'Sign-in from another site',
	})
	async signIn(@Body({ schema: signInSchema }) body: SignIn): Promise<UserResponse> {
		const user = await this.credentials.verify(body.email, body.password);
		if (!user) {
			const payload: ErrorPayload = {
				message: 'Invalid email or password',
				code: 'INVALID_CREDENTIALS',
			};
			throw new UnauthorizedException(payload);
		}
		await this.signInService.signIn(user.id, { method: 'password' });
		return toUserResponse(user);
	}

	@Post('sign-out')
	@HttpCode(204)
	@ApiOperation({ summary: 'Sign this browser out' })
	@ApiNoContentResponse({ description: 'Clears the session cookie' })
	@ApiErrorResponses({ 401: 'Not signed in' })
	async signOut(): Promise<void> {
		await this.signInService.signOut();
	}

	/** Public: the link may be opened in a browser that isn't signed in. */
	@Public()
	@Post('verify-email')
	@HttpCode(204)
	@ApiOperation({ summary: 'Confirm the email address with the token from the link' })
	@ApiNoContentResponse({ description: 'Verified' })
	@ApiErrorResponses({ 400: 'VALIDATION_FAILED or INVALID_TOKEN (unknown, used or expired)' })
	async verifyEmail(@Body({ schema: verifyEmailSchema }) body: VerifyEmail): Promise<void> {
		if (!(await this.emailVerification.verify(body.token))) throw invalidToken();
	}

	@Throttle(RATE_LIMITS.sendsMail)
	@Post('verify-email/resend')
	@HttpCode(204)
	@ApiOperation({ summary: 'Email a new verification link' })
	@ApiNoContentResponse({ description: 'A new link was sent' })
	@ApiErrorResponses({ 400: 'EMAIL_ALREADY_VERIFIED', 401: 'Not signed in' })
	async resendVerification(@CurrentUser() user: User): Promise<void> {
		if (user.emailVerified) {
			const payload: ErrorPayload = {
				message: 'Email address is already verified',
				code: 'EMAIL_ALREADY_VERIFIED',
			};
			throw new BadRequestException(payload);
		}
		await this.emailVerification.send(user);
	}

	@Public()
	@Throttle(RATE_LIMITS.sendsMail)
	@Post('forgot-password')
	@HttpCode(204)
	@ApiOperation({ summary: 'Email a link for choosing a new password' })
	@ApiNoContentResponse({
		description: 'Same answer whether or not the address has an account; a link is sent if it does',
	})
	@ApiErrorResponses({ 400: 'VALIDATION_FAILED' })
	forgotPassword(@Body({ schema: forgotPasswordSchema }) body: ForgotPassword): void {
		// Not awaitable on purpose: the lookup runs after the answer, so timing reveals nothing.
		this.passwordReset.request(body.email);
	}

	@Public()
	@Throttle(RATE_LIMITS.resetPassword)
	@Post('reset-password')
	@HttpCode(204)
	@ApiOperation({ summary: 'Set a new password with the token from the link' })
	@ApiNoContentResponse({
		description: 'Password changed; every session is signed out and the email counts as verified',
	})
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED or PASSWORD_TOO_COMMON (the link still works) or INVALID_TOKEN (unknown, used or expired, or the password or email changed since)',
	})
	async resetPassword(@Body({ schema: resetPasswordSchema }) body: ResetPassword): Promise<void> {
		if (this.commonPasswords.has(body.password)) throw passwordTooCommon();
		if (!(await this.passwordReset.reset(body.token, body.password))) throw invalidToken();
	}
}
