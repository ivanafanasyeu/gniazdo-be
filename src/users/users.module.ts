import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { UserSchema } from './user.entity.js';
import { UsersController } from './users.controller.js';
import { UsersRepository } from './users.repository.js';

@Module({
	imports: [MikroOrmModule.forFeature([UserSchema])],
	controllers: [UsersController],
	providers: [UsersRepository],
	exports: [UsersRepository],
})
export class UsersModule {}
