import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Get, Patch, UnauthorizedException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ApiErrorResponses } from '../errors/api-error-responses.js';
import type { User } from './user.js';
import {
	toUserResponse,
	type UpdateMe,
	updateMeSchema,
	type UserResponse,
	userResponseSchema,
} from './user.schemas.js';
import { UsersRepository } from './users.repository.js';

@ApiTags('users')
@Controller('me')
export class UsersController {
	constructor(private readonly users: UsersRepository) {}

	@Get()
	@ApiOperation({ summary: 'Get the signed-in user' })
	@ApiOkResponse({ standardSchema: userResponseSchema, description: 'The signed-in user' })
	@ApiErrorResponses({ 401: 'Not signed in' })
	getMe(@CurrentUser() user: User): UserResponse {
		return toUserResponse(user);
	}

	@Patch()
	@ApiOperation({ summary: "Change the account's language" })
	@ApiOkResponse({ standardSchema: userResponseSchema, description: 'The updated user' })
	@ApiErrorResponses({ 400: 'VALIDATION_FAILED', 401: 'Not signed in' })
	async updateMe(
		@CurrentUser() user: User,
		@Body({ schema: updateMeSchema }) body: UpdateMe,
	): Promise<UserResponse> {
		// Deleted in another request after this one was authenticated.
		const updated = await this.users.updateLanguage(user.id, body.language);
		if (!updated) throw new UnauthorizedException();
		return toUserResponse(updated);
	}
}
