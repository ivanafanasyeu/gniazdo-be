import type { Loaded } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { ErrorPayload } from '../errors/error-response.js';
import {
	type BuildingReference,
	type GeocodedBuilding,
	GeocodingProvider,
} from '../geocoding/geocoding-provider.js';
import { isSupportedCountry } from '../geocoding/supported-countries.js';
import { type BuildingEntity, BuildingSchema } from './building.entity.js';
import type { BuildingLookup, BuildingRef } from './building.schemas.js';

export type BuildingWithDeveloper = Loaded<BuildingEntity, 'developer'>;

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

	/** The address of a suggestion, from us or the geocoder: never what the client says it is. */
	async lookup(ref: BuildingReference): Promise<BuildingLookup> {
		const known = await this.em.findOne(BuildingSchema, {
			source: 'osm',
			externalId: ref.externalId,
		});
		if (known) return this.toLookup(known);

		const found = await this.geocode(ref);
		const [id] = await this.findExisting(this.em, [found]);
		if (id) return this.toLookup(await this.getById(id));
		const { address, city, countryCode } = found;
		return { id: null, address, city, countryCode };
	}

	/**
	 * A building we have, or its address from the geocoder: what the client says about it is never
	 * stored. May call the geocoder, so keep it out of transactions; `ensureExists` does the insert.
	 */
	async resolve(ref: BuildingRef): Promise<KnownBuilding | GeocodedBuilding> {
		if ('id' in ref) {
			if ((await this.em.count(BuildingSchema, { id: ref.id })) === 0) throw this.notFound();
			return { id: ref.id };
		}
		const { source, externalId } = ref;
		const known = await this.em.findOne(
			BuildingSchema,
			{ source, externalId },
			{ fields: ['id'], disableIdentityMap: true },
		);
		return known ? { id: known.id } : this.geocode(ref);
	}

	/**
	 * Our ids of these buildings, in the same order. Matches the OSM id, or the same house number
	 * within 15 m: OSM ids change, and one house may have several (docs/data-model.md#buildings).
	 */
	async findExisting(
		em: EntityManager,
		buildings: GeocodedBuilding[],
	): Promise<(string | undefined)[]> {
		if (buildings.length === 0) return [];
		const refs = buildings.map(
			({ source, externalId, countryCode, houseNumber, location }, position) => ({
				position,
				source,
				external_id: externalId,
				country_code: countryCode,
				house_number: houseNumber,
				...location,
			}),
		);
		const rows = await em.execute<{ position: number; id: string }[]>(
			`select ref.position, match.id
			from jsonb_to_recordset(?::jsonb) as ref(position int, source text, external_id text,
				country_code char(2), house_number text, lat float8, lng float8)
			cross join lateral (
				select id from buildings b
				where (b.source = ref.source and b.external_id = ref.external_id)
					or (b.country_code = ref.country_code
						and lower(b.house_number) = lower(ref.house_number)
						and ST_DWithin(b.location,
							ST_SetSRID(ST_MakePoint(ref.lng, ref.lat), 4326)::geography, 15))
				order by (b.source = ref.source and b.external_id = ref.external_id) desc
				limit 1
			) match`,
			[JSON.stringify(refs)],
		);
		const ids = new Map(rows.map((row) => [row.position, row.id]));
		return buildings.map((_, position) => ids.get(position));
	}

	/** Runs in the caller's transaction, so a building is never left without the review that added it. */
	async ensureExists(
		em: EntityManager,
		building: KnownBuilding | GeocodedBuilding,
	): Promise<string> {
		if ('id' in building) return building.id;

		// Two first reviews of one house may carry different OSM ids, which no unique constraint catches.
		const { countryCode, street, houseNumber } = building;
		const house = [countryCode, street ?? '', houseNumber].join('|').toLowerCase();
		await em.execute('select pg_advisory_xact_lock(hashtextextended(?, 0))', [house]);

		const [existing] = await this.findExisting(em, [building]);
		if (existing) return existing;

		const created = await em.upsert(BuildingSchema, building, {
			onConflictFields: ['source', 'externalId'],
			onConflictAction: 'ignore',
		});
		return created.id;
	}

	private async geocode(ref: BuildingReference): Promise<GeocodedBuilding> {
		const { externalId, location } = ref;
		const found = await this.geocoder.findBuilding({ externalId, location });
		if (!found) {
			const payload: ErrorPayload = {
				message: 'No building with an address was found there',
				code: 'BUILDING_NOT_RECOGNISED',
			};
			throw new BadRequestException(payload);
		}
		if (!isSupportedCountry(found.countryCode)) {
			const payload: ErrorPayload = {
				message: 'Buildings in this country can’t be reviewed yet',
				code: 'COUNTRY_NOT_SUPPORTED',
			};
			throw new BadRequestException(payload);
		}
		return found;
	}

	private toLookup({ id, address, city, countryCode }: BuildingEntity): BuildingLookup {
		return { id, address, city: city ?? null, countryCode };
	}

	private notFound(): NotFoundException {
		const payload: ErrorPayload = { message: 'Building not found', code: 'BUILDING_NOT_FOUND' };
		return new NotFoundException(payload);
	}
}
