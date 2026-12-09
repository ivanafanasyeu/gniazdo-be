import { MikroORM } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';

/**
 * Terminus' MikroOrmHealthIndicator checks the connection's `connected` flag first, but MikroORM 7
 * connects lazily on the first query, so it reports "down" until something else queries the DB.
 * Running the query ourselves connects on demand and still fails when the database is unreachable.
 */
@Injectable()
export class DatabaseHealthIndicator {
	constructor(
		private readonly orm: MikroORM,
		private readonly health: HealthIndicatorService,
	) {}

	async pingCheck<Key extends string>(key: Key, timeoutMs = 1500) {
		const indicator = this.health.check(key);
		try {
			await Promise.race([
				this.orm.em.getConnection().execute('select 1'),
				new Promise((_, reject) =>
					setTimeout(() => reject(new Error(`timeout after ${timeoutMs}ms`)), timeoutMs).unref(),
				),
			]);
			return indicator.up();
		} catch (error) {
			// Connection errors (e.g. ECONNREFUSED) arrive as an AggregateError with an empty message.
			const err = error as Error & { code?: string };
			return indicator.down({ message: err.message || err.code || err.name || String(error) });
		}
	}
}
