import { CurrentUser, SignInService } from '@nestjs/authentication';
import { Body, Controller, Delete, ForbiddenException, HttpCode } from '@nestjs/common';

import type { ErrorPayload } from '../errors/error-response.js';
import type { User } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';
import { type PasswordConfirmation, passwordConfirmationSchema } from './auth.schemas.js';
import { CredentialsService } from './credentials.service.js';

@Controller('me')
export class AccountController {
	constructor(
		private readonly credentials: CredentialsService,
		private readonly signInService: SignInService,
		private readonly users: UsersRepository,
	) {}

	/** Password required, so a stolen session cookie can't erase the account. */
	@Delete()
	@HttpCode(204)
	async deleteAccount(
		@CurrentUser() user: User,
		@Body({ schema: passwordConfirmationSchema }) body: PasswordConfirmation,
	): Promise<void> {
		if (!(await this.credentials.verifyPassword(user.id, body.password))) {
			const payload: ErrorPayload = { message: 'Wrong password', code: 'INVALID_PASSWORD' };
			throw new ForbiddenException(payload);
		}
		await this.signInService.signOutEverywhere(user.id);
		await this.users.delete(user.id);
	}
}
