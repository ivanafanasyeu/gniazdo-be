import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';

import { ObservabilityModule } from '../observability/observability.module.js';
import { HttpErrorFilter } from './http-error.filter.js';
import { createValidationPipe } from './validation.pipe.js';

/** Providers rather than `useGlobal*` in main.ts, so the e2e testing module gets them too. */
@Module({
	imports: [ObservabilityModule],
	providers: [
		{ provide: APP_FILTER, useClass: HttpErrorFilter },
		{ provide: APP_PIPE, useFactory: createValidationPipe },
	],
})
export class ErrorsModule {}
