import type { Loaded } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { ErrorPayload } from '../errors/error-response.js';
import {
	type BuildingReference,
	type GeocodedBuilding,
	GeocodingProvider,
} from '../geocoding/geocoding-provider.js';
import { type BuildingEntity, BuildingSchema } from './building.entity.js';

export type BuildingWithDeveloper = Loaded<BuildingEntity, 'developer'>;

/** Poland at launch, the EU shortly after (docs/product.md). */
const SUPPORTED_COUNTRIES = new Set(['PL']);

type KnownBuilding = { id: string };

@Injectable()
export class BuildingsService {
	constructor(
		private readonly em: EntityManager,
		private readonly geocoder: GeocodingProvider,
	) {}

	async getById(id: string): Promise<BuildingWithDeveloper> {
		const building = await this.em.findOne(BuildingSchema, { id }, { populate: ['developer'] });
		if (!building) throw this.notFound();
		return building;
	}

	/**
	 * A building we have, or its address from the geocoder: what the client says about it is never
	 * stored. May call the geocoder, so keep it out of transactions; `ensureExists` does the insert.
	 */
	async resolve(
		ref: KnownBuilding | ({ source: 'osm' } & BuildingReference),
	): Promise<KnownBuilding | GeocodedBuilding> {
		if ('id' in ref) {
			if ((await this.em.count(BuildingSchema, { id: ref.id })) === 0) throw this.notFound();
			return { id: ref.id };
		}
		const { source, externalId, location } = ref;
		const known = await this.em.findOne(
			BuildingSchema,
			{ source, externalId },
			{ fields: ['id'], disableIdentityMap: true },
		);
		if (known) return { id: known.id };

		const found = await this.geocoder.findBuilding({ externalId, location });
		if (!found) {
			const payload: ErrorPayload = {
				message: 'No building with an address was found there',
				code: 'BUILDING_NOT_RECOGNISED',
			};
			throw new BadRequestException(payload);
		}
		if (!SUPPORTED_COUNTRIES.has(found.countryCode)) {
			const payload: ErrorPayload = {
				message: 'Buildings in this country can’t be reviewed yet',
				code: 'COUNTRY_NOT_SUPPORTED',
			};
			throw new BadRequestException(payload);
		}
		return found;
	}

	/** Runs in the caller's transaction, so a building is never left without the review that added it. */
	async ensureExists(
		em: EntityManager,
		building: KnownBuilding | GeocodedBuilding,
	): Promise<string> {
		if ('id' in building) return building.id;

		// Two first reviews of one house may carry different OSM ids, which no unique constraint catches.
		const { countryCode, street, houseNumber, location } = building;
		const house = [countryCode, street ?? '', houseNumber].join('|').toLowerCase();
		await em.execute('select pg_advisory_xact_lock(hashtextextended(?, 0))', [house]);

		const [existing] = await em.execute<{ id: string }[]>(
			`select id from buildings
			where (source = ? and external_id = ?)
				or (country_code = ? and lower(house_number) = lower(?)
					and ST_DWithin(location, ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography, 15))
			order by (source = ? and external_id = ?) desc
			limit 1`,
			[
				building.source,
				building.externalId,
				countryCode,
				houseNumber,
				location.lng,
				location.lat,
				building.source,
				building.externalId,
			],
		);
		if (existing) return existing.id;

		const created = await em.upsert(BuildingSchema, building, {
			onConflictFields: ['source', 'externalId'],
			onConflictAction: 'ignore',
		});
		return created.id;
	}

	private notFound(): NotFoundException {
		const payload: ErrorPayload = { message: 'Building not found', code: 'BUILDING_NOT_FOUND' };
		return new NotFoundException(payload);
	}
}
