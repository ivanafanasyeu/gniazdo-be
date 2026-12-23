import { Controller, Get } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';

import { Public } from '../auth/public.decorator.js';
import { DatabaseHealthIndicator } from './database.health.js';

@ApiExcludeController()
@Public()
// Load balancers poll these.
@SkipThrottle()
@Controller()
export class HealthController {
	constructor(
		private readonly health: HealthCheckService,
		private readonly db: DatabaseHealthIndicator,
	) {}

	/** Liveness: the process is up. Never touches the database. */
	@Get('health')
	@HealthCheck()
	liveness() {
		return this.health.check([]);
	}

	/** Readiness: the app can serve requests (database reachable). */
	@Get('ready')
	@HealthCheck()
	readiness() {
		return this.health.check([() => this.db.pingCheck('database')]);
	}
}
