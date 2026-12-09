import {
	CurrentUser,
	EmailVerificationService,
	Public,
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

import type { ErrorPayload } from '../errors/error-response.js';
import type { User } from '../users/user.js';
import {
	type SignIn,
	signInSchema,
	type SignUp,
	signUpSchema,
	type VerifyEmail,
	verifyEmailSchema,
} from './auth.schemas.js';
import { CredentialsService } from './credentials.service.js';

@Controller('auth')
export class AuthController {
	constructor(
		private readonly credentials: CredentialsService,
		private readonly signInService: SignInService,
		private readonly emailVerification: EmailVerificationService,
	) {}

	@Public()
	@Post('sign-up')
	async signUp(@Body({ schema: signUpSchema }) body: SignUp): Promise<User> {
		const user = await this.credentials.register(body);
		await this.signInService.signIn(user.id, { method: 'password' });
		await this.emailVerification.send(user);
		return user;
	}

	@Public()
	@Post('sign-in')
	@HttpCode(200)
	async signIn(@Body({ schema: signInSchema }) body: SignIn): Promise<User> {
		const user = await this.credentials.verify(body.email, body.password);
		if (!user) {
			const payload: ErrorPayload = {
				message: 'Invalid email or password',
				code: 'INVALID_CREDENTIALS',
			};
			throw new UnauthorizedException(payload);
		}
		await this.signInService.signIn(user.id, { method: 'password' });
		return user;
	}

	@Post('sign-out')
	@HttpCode(204)
	async signOut(): Promise<void> {
		await this.signInService.signOut();
	}

	/** Public: the link may be opened in a browser that isn't signed in. */
	@Public()
	@Post('verify-email')
	@HttpCode(204)
	async verifyEmail(@Body({ schema: verifyEmailSchema }) body: VerifyEmail): Promise<void> {
		const verified = await this.emailVerification.verify(body.token);
		if (!verified) {
			const payload: ErrorPayload = {
				message: 'The link is invalid, used or expired',
				code: 'INVALID_TOKEN',
			};
			throw new BadRequestException(payload);
		}
	}

	@Post('verify-email/resend')
	@HttpCode(204)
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
}
