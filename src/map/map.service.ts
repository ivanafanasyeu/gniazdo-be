import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';

import { ScoresService } from '../scores/scores.service.js';
import { type Bbox, cellSize, snapToCells } from './map-grid.js';
import type { MapBuilding, MapBuildings, MapGroup, MapQuery } from './map.schemas.js';

/** About what the frontend draws without slowing down; above it, groups. */
export const MAX_BUILDINGS = 200;

interface BuildingRow {
	id: string;
	address: string;
	lat: number;
	lng: number;
	/** Never null: every review rates at least one category (`reviews_any_rating_check`). */
	score: number;
	reviewCount: number;
}

interface CellRow {
	count: number;
	id: string;
	lat: number;
	lng: number;
	west: number;
	south: number;
	east: number;
	north: number;
}

/**
 * Buildings with a published review, in a box. The box is compared as geometry, so its edges are
 * the parallels and meridians the map shows (as geography they would be great circles);
 * `idx_buildings_location_geom` serves it.
 */
const IN_BOX = `
	st_makeenvelope(?, ?, ?, ?, 4326) && (b.location::geometry)
	and exists (select 1 from reviews r where r.building_id = b.id and r.status = 'published')`;

const boxParams = (box: Bbox) => [box.west, box.south, box.east, box.north];

@Injectable()
export class MapService {
	constructor(
		private readonly em: EntityManager,
		private readonly scores: ScoresService,
	) {}

	async buildings({ bbox, zoom }: MapQuery): Promise<MapBuildings> {
		const [{ count }] = await this.em.execute<{ count: number }[]>(
			`select count(*)::int as count from (select 1 from buildings b where ${IN_BOX} limit ?) t`,
			[...boxParams(bbox), MAX_BUILDINGS + 1],
		);
		if (count <= MAX_BUILDINGS) {
			const rows = await this.findBuildings(IN_BOX, boxParams(bbox));
			return { items: rows.map(toBuilding) };
		}
		return { items: await this.groups(bbox, cellSize(zoom)) };
	}

	private async groups(bbox: Bbox, cell: number): Promise<(MapBuilding | MapGroup)[]> {
		const box = snapToCells(bbox, cell);
		const cells = await this.em.execute<CellRow[]>(
			`select count(*)::int as count, min(id::text) as id,
				avg(st_y(g))::float8 as lat, avg(st_x(g))::float8 as lng,
				min(st_x(g))::float8 as west, min(st_y(g))::float8 as south,
				max(st_x(g))::float8 as east, max(st_y(g))::float8 as north
			from (select b.id, b.location::geometry as g from buildings b where ${IN_BOX}) t
			-- Floor, as snapToCells(): st_snaptogrid() rounds, so its cells are off by half.
			group by floor(st_x(g) / ?), floor(st_y(g) / ?)`,
			[...boxParams(box), cell, cell],
		);
		const singles = cells.filter((row) => row.count === 1).map((row) => row.id);
		const buildings =
			singles.length > 0
				? // One array literal: MikroORM would spread a JS array into separate parameters.
					await this.findBuildings('b.id = any(?::uuid[])', [`{${singles.join(',')}}`])
				: [];
		return [...buildings.map(toBuilding), ...cells.filter((row) => row.count > 1).map(toGroup)];
	}

	private findBuildings(where: string, params: unknown[]): Promise<BuildingRow[]> {
		return this.em.execute<BuildingRow[]>(
			`select b.id, b.address,
				st_y(b.location::geometry)::float8 as lat, st_x(b.location::geometry)::float8 as lng,
				${this.scores.overallSql('r')} as score, count(*)::int as "reviewCount"
			from buildings b
			join reviews r on r.building_id = b.id and r.status = 'published'
			where ${where}
			group by b.id
			order by b.id`,
			params,
		);
	}
}

function toBuilding(row: BuildingRow): MapBuilding {
	return {
		type: 'building',
		id: row.id,
		location: { lat: row.lat, lng: row.lng },
		address: row.address,
		score: row.score,
		reviewCount: row.reviewCount,
	};
}

function toGroup(row: CellRow): MapGroup {
	return {
		type: 'group',
		location: { lat: row.lat, lng: row.lng },
		count: row.count,
		bounds: [row.west, row.south, row.east, row.north],
	};
}
