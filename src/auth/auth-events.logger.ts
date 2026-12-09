import { AuthenticationEvents } from '@nestjs/authentication';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { Subscription } from 'rxjs';

/** Ids only: no emails, IPs or user agents (docs/compliance.md#logs). */
@Injectable()
export class AuthEventsLogger implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger('AuthEvents');
	private subscription?: Subscription;

	constructor(private readonly events: AuthenticationEvents) {}

	onModuleInit() {
		this.subscription = this.events.events$.subscribe((event) => {
			const { type } = event;
			const userId = 'userId' in event ? event.userId : undefined;
			const fields: Record<string, unknown> = { event: type, userId };
			if ('method' in event && event.method) fields.method = event.method;
			if ('everywhere' in event && event.everywhere) fields.everywhere = true;
			if (type === 'refresh-token-reused' || type === 'session-touch-failed') {
				this.logger.warn(fields, `auth ${type}`);
			} else {
				this.logger.log(fields, `auth ${type}`);
			}
		});
	}

	onModuleDestroy() {
		this.subscription?.unsubscribe();
	}
}
