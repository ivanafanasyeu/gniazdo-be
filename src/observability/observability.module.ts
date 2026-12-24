import { Module } from '@nestjs/common';

import { ErrorReporter, SentryErrorReporter } from './error-reporter.js';

@Module({
	providers: [{ provide: ErrorReporter, useClass: SentryErrorReporter }],
	exports: [ErrorReporter],
})
export class ObservabilityModule {}
