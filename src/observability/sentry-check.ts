// `pnpm sentry:check`: one test error, to see the setup work end to end without a route for it.
import './instrument.js';
import * as Sentry from '@sentry/nestjs';

if (!Sentry.isInitialized()) {
	console.error('SENTRY_DSN is not set (.env): nothing to send.');
	process.exit(1);
}

const eventId = Sentry.captureException(
	new Error('Sentry check from gniazdo-be (test@example.com must arrive as [email])'),
	{ tags: { check: 'manual' } },
);
const sent = await Sentry.flush(5000);
console.log(sent ? `Sent event ${eventId}.` : 'Not sent within 5 s: check the DSN and network.');
process.exit(sent ? 0 : 1);
