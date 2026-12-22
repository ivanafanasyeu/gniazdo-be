import { PasswordHasher } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';

import type { Language } from '../users/languages.js';
import type { User } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';

@Injectable()
export class CredentialsService {
	constructor(
		private readonly users: UsersRepository,
		private readonly passwordHasher: PasswordHasher,
	) {}

	async register(input: { email: string; password: string; language?: Language }): Promise<User> {
		return this.users.create({
			email: input.email,
			passwordHash: await this.passwordHasher.hash(input.password),
			language: input.language,
		});
	}

	async verify(email: string, password: string): Promise<User | null> {
		const found = await this.users.findCredentials(email);
		// No account: verify() checks a dummy hash, so timing doesn't reveal which emails exist.
		const valid = await this.passwordHasher.verify(password, found?.passwordHash);
		if (!valid || !found) return null;
		if (this.passwordHasher.needsRehash(found.passwordHash)) {
			await this.users.updatePasswordHash(found.user.id, await this.passwordHasher.hash(password));
		}
		return found.user;
	}

	async verifyPassword(userId: string, password: string): Promise<boolean> {
		return this.passwordHasher.verify(password, await this.users.findPasswordHash(userId));
	}
}
