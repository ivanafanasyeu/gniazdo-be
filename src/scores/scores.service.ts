import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';

import { RATING_KEYS, ReviewSchema } from '../reviews/review.entity.js';
import type { Scores } from './scores.schemas.js';

type ScoresRow = { reviewCount: number; overall: number | null } & Record<string, number | null>;

/** Plain averages, calculated when read: decisions/0015. */
@Injectable()
export class ScoresService {
	constructor(private readonly em: EntityManager) {}

	/**
	 * The overall score as an SQL expression over aggregated review rows (`alias` is the reviews
	 * table), so a query that groups by building gives the same number as `forBuilding()`.
	 */
	overallSql(alias = 'reviews'): string {
		const averages = this.ratingColumns()
			.map(({ column }) => `avg(${alias}.${column})`)
			.join(', ');
		return `round((select avg(average) from unnest(array[${averages}]) average), 1)::float8`;
	}

	private ratingColumns() {
		const { properties } = this.em.getMetadata().get(ReviewSchema);
		return RATING_KEYS.map((key) => ({ key, column: properties[key].fieldNames[0] }));
	}

	async forBuilding(buildingId: string): Promise<Scores> {
		const columns = this.ratingColumns();
		const perRating = columns.map(
			({ key, column }) =>
				`round(avg(${column}), 1)::float8 as "${key}Average", count(${column})::int as "${key}Count"`,
		);
		const [row] = await this.em.execute<ScoresRow[]>(
			`select count(*)::int as "reviewCount",
				${this.overallSql()} as overall,
				${perRating.join(', ')}
			from reviews
			where building_id = ? and status = 'published'`,
			[buildingId],
		);
		return {
			reviewCount: row.reviewCount,
			overall: row.overall,
			ratings: Object.fromEntries(
				RATING_KEYS.map((key) => {
					const average = row[`${key}Average`];
					return [key, average === null ? null : { average, count: row[`${key}Count`] }];
				}),
			) as Scores['ratings'],
		};
	}
}
