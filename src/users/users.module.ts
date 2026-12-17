import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { UnverifiedAccountsCleanup } from './unverified-accounts.cleanup.js';
import { UserSchema } from './user.entity.js';
import { UsersController } from './users.controller.js';
import { UsersRepository } from './users.repository.js';

@Module({
	imports: [MikroOrmModule.forFeature([UserSchema])],
	controllers: [UsersController],
	providers: [UsersRepository, UnverifiedAccountsCleanup],
	exports: [UsersRepository],
})
export class UsersModule {}
