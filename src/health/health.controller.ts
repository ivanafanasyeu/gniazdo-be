import { Public } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';

import { DatabaseHealthIndicator } from './database.health.js';

@Public()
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
