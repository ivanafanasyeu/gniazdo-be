import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../config/env.js';
import { InMemoryMailer } from './in-memory.mailer.js';
import { Mailer } from './mailer.js';
import { MailpitMailer } from './mailpit.mailer.js';

export function createMailer(
	env: Pick<Env, 'NODE_ENV' | 'MAIL_TRANSPORT' | 'MAILPIT_URL' | 'MAIL_FROM'>,
): Mailer {
	switch (env.MAIL_TRANSPORT) {
		case 'memory':
			// Mail would silently go nowhere: never in production.
			if (env.NODE_ENV === 'production') {
				throw new Error('MAIL_TRANSPORT=memory is for tests; it is refused in production');
			}
			return new InMemoryMailer();
		case 'mailpit':
			return new MailpitMailer(env.MAILPIT_URL, env.MAIL_FROM);
	}
}

@Module({
	providers: [
		{
			provide: Mailer,
			inject: [ConfigService],
			useFactory: (config: ConfigService<Env, true>) =>
				createMailer({
					NODE_ENV: config.get('NODE_ENV', { infer: true }),
					MAIL_TRANSPORT: config.get('MAIL_TRANSPORT', { infer: true }),
					MAILPIT_URL: config.get('MAILPIT_URL', { infer: true }),
					MAIL_FROM: config.get('MAIL_FROM', { infer: true }),
				}),
		},
	],
	exports: [Mailer],
})
export class MailModule {}
