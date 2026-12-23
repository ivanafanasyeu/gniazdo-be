import { CurrentUser } from '@nestjs/authentication';
import {
	BadRequestException,
	Body,
	Controller,
	Delete,
	ForbiddenException,
	HttpCode,
	Post,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { ApiErrorResponses } from '../errors/api-error-responses.js';
import type { ErrorPayload } from '../errors/error-response.js';
import { RATE_LIMITS } from '../rate-limit/limits.js';
import type { User } from '../users/user.js';
import { AccountDeletionService } from './account-deletion.service.js';
import {
	type AccountDeletion,
	accountDeletionSchema,
	type ConfirmDeletion,
	confirmDeletionSchema,
	type PasswordConfirmation,
	passwordConfirmationSchema,
} from './auth.schemas.js';
import { CredentialsService } from './credentials.service.js';
import { Public } from './public.decorator.js';

@ApiTags('users')
@Controller('me')
export class AccountController {
	constructor(
		private readonly credentials: CredentialsService,
		private readonly accountDeletion: AccountDeletionService,
	) {}

	/** Password required, so a stolen session cookie can't start it. */
	@Throttle(RATE_LIMITS.deleteAccount)
	@Delete()
	@ApiOperation({
		summary: 'Email a link that deletes the account; an unverified account is deleted at once',
	})
	@ApiOkResponse({
		standardSchema: accountDeletionSchema,
		description: 'A new link replaces the previous one',
	})
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED',
		401: 'Not signed in',
		403: 'INVALID_PASSWORD',
	})
	async deleteAccount(
		@CurrentUser() user: User,
		@Body({ schema: passwordConfirmationSchema }) body: PasswordConfirmation,
	): Promise<AccountDeletion> {
		if (!(await this.credentials.verifyPassword(user.id, body.password))) {
			const payload: ErrorPayload = { message: 'Wrong password', code: 'INVALID_PASSWORD' };
			throw new ForbiddenException(payload);
		}
		return this.accountDeletion.request(user);
	}

	/** Public: the link may be opened in a browser that isn't signed in. */
	@Public()
	@Post('confirm-deletion')
	@HttpCode(204)
	@ApiOperation({
		summary: 'Delete the account and everything linked to it, with the token from the link',
	})
	@ApiNoContentResponse({ description: 'Deleted; every session is signed out' })
	@ApiErrorResponses({ 400: 'VALIDATION_FAILED or INVALID_TOKEN (unknown, used or expired)' })
	async confirmDeletion(
		@Body({ schema: confirmDeletionSchema }) body: ConfirmDeletion,
	): Promise<void> {
		if (!(await this.accountDeletion.confirm(body.token))) {
			const payload: ErrorPayload = {
				message: 'The link is invalid, used or expired',
				code: 'INVALID_TOKEN',
			};
			throw new BadRequestException(payload);
		}
	}
}
