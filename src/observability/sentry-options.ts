import type { Breadcrumb, ErrorEvent, ExhaustiveDataCollection, NodeOptions } from '@sentry/nestjs';

import type { SentryEnv } from '../config/env.js';
import { EMAIL } from '../reviews/personal-data.js';

const EMAILS = new RegExp(EMAIL.source, 'gu');
const BREADCRUMB_DATA = ['method', 'status_code', 'url'];

function redact(text: string): string {
	return text.replace(EMAILS, '[email]');
}

// Query strings can carry addresses typed by users, as in the logs.
function withoutQuery(url: string): string {
	return url.split(/[?#]/, 1)[0];
}

/**
 * Same rules as the logs (docs/compliance.md#logs): no headers, cookies, bodies, query strings or IP
 * addresses, and no emails in messages. The user is their id only.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
	if (event.request) {
		const { method, url } = event.request;
		event.request = { method, url: url === undefined ? undefined : withoutQuery(url) };
	}
	event.user = event.user?.id === undefined ? undefined : { id: event.user.id };
	if (event.message) event.message = redact(event.message);
	for (const exception of event.exception?.values ?? []) {
		if (exception.value) exception.value = redact(exception.value);
	}
	event.breadcrumbs = event.breadcrumbs?.map(scrubBreadcrumb);
	return event;
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
	if (breadcrumb.message) breadcrumb.message = redact(breadcrumb.message);
	if (breadcrumb.data) {
		const data: Record<string, unknown> = {};
		for (const key of BREADCRUMB_DATA) {
			if (breadcrumb.data[key] !== undefined) data[key] = breadcrumb.data[key];
		}
		if (typeof data.url === 'string') data.url = withoutQuery(data.url);
		breadcrumb.data = data;
	}
	return breadcrumb;
}

/** `undefined` without a DSN: Sentry is then never started (decisions/0019). */
export function sentryOptions(env: SentryEnv, release?: string): NodeOptions | undefined {
	if (!env.SENTRY_DSN) return undefined;
	return {
		dsn: env.SENTRY_DSN,
		environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
		release,
		// Every category named, so an SDK update that adds one fails the build until it is decided.
		dataCollection: {
			userInfo: false,
			cookies: false,
			httpHeaders: false,
			httpBodies: [],
			urlQueryParams: false,
			graphQL: { document: false, variables: false },
			genAI: { inputs: false, outputs: false },
			mcp: { inputs: false, outputs: false },
			databaseQueryData: false,
			queues: false,
			// Locals can hold passwords and emails.
			stackFrameVariables: false,
			frameContextLines: 5,
		} satisfies ExhaustiveDataCollection,
		beforeSend: scrubEvent,
		beforeBreadcrumb: scrubBreadcrumb,
	};
}
