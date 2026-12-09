import { CurrentUser } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ApiErrorResponses } from '../errors/api-error-responses.js';
import type { User } from './user.js';
import { toUserResponse, type UserResponse, userResponseSchema } from './user.schemas.js';

@ApiTags('users')
@Controller('me')
export class UsersController {
	@Get()
	@ApiOperation({ summary: 'Get the signed-in user' })
	@ApiOkResponse({ standardSchema: userResponseSchema, description: 'The signed-in user' })
	@ApiErrorResponses({ 401: 'Not signed in' })
	getMe(@CurrentUser() user: User): UserResponse {
		return toUserResponse(user);
	}
}
