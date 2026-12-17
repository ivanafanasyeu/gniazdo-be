import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { UsersRepository } from './users.repository.js';

export const UNVERIFIED_ACCOUNT_DAYS = 7;

/** Mostly bots and mistyped addresses; they can't have reviews (decisions/0016). */
@Injectable()
export class UnverifiedAccountsCleanup {
	private readonly logger = new Logger(UnverifiedAccountsCleanup.name);

	constructor(private readonly users: UsersRepository) {}

	@Cron(CronExpression.EVERY_HOUR)
	async run(): Promise<void> {
		const cutoff = new Date(Date.now() - UNVERIFIED_ACCOUNT_DAYS * 24 * 60 * 60 * 1000);
		const deleted = await this.users.deleteUnverifiedBefore(cutoff);
		if (deleted > 0) this.logger.log({ deleted }, 'unverified accounts deleted');
	}
}
