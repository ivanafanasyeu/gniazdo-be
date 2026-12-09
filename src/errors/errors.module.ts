import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';

import { HttpErrorFilter } from './http-error.filter.js';
import { createValidationPipe } from './validation.pipe.js';

/**
 * Global request validation and error responses. Registered as providers (not `useGlobal*` in
 * main.ts) so the e2e testing module gets them too.
 */
@Module({
	providers: [
		{ provide: APP_FILTER, useClass: HttpErrorFilter },
		{ provide: APP_PIPE, useFactory: createValidationPipe },
	],
})
export class ErrorsModule {}
