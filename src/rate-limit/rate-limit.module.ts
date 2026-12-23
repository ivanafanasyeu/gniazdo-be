import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';

import { DEFAULT_LIMIT } from './limits.js';
import { RateLimitGuard } from './rate-limit.guard.js';

/** Counters in memory: right for one API instance; several would need a shared store. */
@Module({
	imports: [ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ...DEFAULT_LIMIT }] })],
	providers: [RateLimitGuard, { provide: APP_GUARD, useExisting: RateLimitGuard }],
})
export class RateLimitModule {}
