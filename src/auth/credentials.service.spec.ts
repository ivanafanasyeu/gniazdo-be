import { PasswordHasher } from '@nestjs/authentication';

import type { User } from '../users/user.js';
import type { UsersRepository } from '../users/users.repository.js';
import { CredentialsService } from './credentials.service.js';

const user: User = {
	id: 'u1',
	email: 'a@b.pl',
	language: 'en',
	emailVerified: false,
	createdAt: new Date(),
};

function setup(found: { user: User; passwordHash: string } | null, logN = 10) {
	const users = {
		findCredentials: vi.fn().mockResolvedValue(found),
		updatePasswordHash: vi.fn(),
	};
	const hasher = new PasswordHasher({ logN });
	const service = new CredentialsService(users as unknown as UsersRepository, hasher);
	return { users, hasher, service };
}

describe('CredentialsService.verify', () => {
	it('checks a dummy hash for an unknown email (no early return)', async () => {
		const { hasher, service } = setup(null);
		const verify = vi.spyOn(hasher, 'verify');
		expect(await service.verify('nobody@b.pl', 'whatever')).toBeNull();
		expect(verify).toHaveBeenCalledWith('whatever', undefined);
	});

	it('returns the user for the right password, null for a wrong one', async () => {
		const hasher = new PasswordHasher({ logN: 10 });
		const passwordHash = await hasher.hash('right password');
		const { service } = setup({ user, passwordHash });
		expect(await service.verify(user.email, 'right password')).toEqual(user);
		expect(await service.verify(user.email, 'wrong password')).toBeNull();
	});

	it('rehashes a hash made with older parameters', async () => {
		const old = await new PasswordHasher({ logN: 10 }).hash('right password');
		const { users, service } = setup({ user, passwordHash: old }, 11);
		await service.verify(user.email, 'right password');
		expect(users.updatePasswordHash).toHaveBeenCalledWith(
			user.id,
			expect.stringMatching(/^\$scrypt\$/),
		);
	});
});
