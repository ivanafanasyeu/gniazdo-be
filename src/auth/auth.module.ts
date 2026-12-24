import './auth.types.js';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { AuthenticationModule } from '@nestjs/authentication';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../config/env.js';
import { MailModule } from '../mail/mail.module.js';
import { ObservabilityModule } from '../observability/observability.module.js';
import { UsersModule } from '../users/users.module.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { AccountController } from './account.controller.js';
import { AuthEventsLogger } from './auth-events.logger.js';
import { AuthController } from './auth.controller.js';
import { CommonPasswords } from './common-passwords.js';
import { CredentialsService } from './credentials.service.js';
import { EmailVerification } from './email-verification.handler.js';
import { PasswordReset } from './password-reset.handler.js';
import { SessionAuth } from './session-auth.provider.js';
import { SessionsController } from './sessions.controller.js';
import { EmailTokenSchema, SessionSchema } from './storage/auth-storage.entities.js';
import { PostgresAuthStore } from './storage/postgres-auth.store.js';

/** decisions/0011. Its global guard closes every route; open one with `@Public()`. */
@Module({
	imports: [
		AuthenticationModule.forRootAsync({
			inject: [ConfigService],
			useFactory: (config: ConfigService<Env, true>) => {
				const webApp = new URL(config.get('WEB_APP_URL', { infer: true }));
				return {
					session: {
						absoluteTtl: '30d',
						idleTtl: '7d',
						// The site's origin (decisions/0021); writes from any other count as anonymous.
						trustedOrigins: [webApp.origin],
						// No IP address: data minimisation.
						metadata: (req) => {
							const ua = req.headers['user-agent'];
							return typeof ua === 'string' ? { userAgent: ua.slice(0, 256) } : {};
						},
					},
					emailVerification: { url: new URL('/verify-email', webApp).href, ttl: '24h' },
					passwordReset: { url: new URL('/reset-password', webApp).href, ttl: '1h' },
				};
			},
		}),
		MikroOrmModule.forFeature([SessionSchema, EmailTokenSchema]),
		UsersModule,
		MailModule,
		ObservabilityModule,
	],
	controllers: [AuthController, SessionsController, AccountController],
	providers: [
		PostgresAuthStore,
		SessionAuth,
		CommonPasswords,
		CredentialsService,
		AccountDeletionService,
		EmailVerification,
		PasswordReset,
		AuthEventsLogger,
	],
})
export class AuthModule {}
