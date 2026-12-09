import { CurrentUser } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';

import type { User } from './user.js';

@Controller('me')
export class UsersController {
	@Get()
	me(@CurrentUser() user: User): User {
		return user;
	}
}
