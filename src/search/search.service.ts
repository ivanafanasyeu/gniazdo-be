import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';

import { BuildingsService } from '../buildings/buildings.service.js';
import { type GeocodedBuilding, GeocodingProvider } from '../geocoding/geocoding-provider.js';
import type { SupportedCountry } from '../geocoding/supported-countries.js';
import { parseSearchQuery, type SearchQuery } from './search-query.js';
import type { SearchResponse } from './search.schemas.js';

const MAX_RESULTS = 10;
const ENOUGH_RESULTS = 3;

interface KnownBuilding {
	id: string;
	address: string;
	houseNumber: string | null;
	reviewCount: number;
}
interface Suggestion {
	houseNumber: string | null;
	item: SearchResponse['items'][number];
}

const escapeLike = (word: string) => word.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class SearchService {
	constructor(
		private readonly em: EntityManager,
		private readonly buildings: BuildingsService,
		private readonly geocoder: GeocodingProvider,
	) {}

	/** Our own buildings first: free and fast. The geocoder only when they may not be enough. */
	async search(text: string, country: SupportedCountry): Promise<SearchResponse> {
		const query = parseSearchQuery(text);
		if (query.words.length === 0) return { items: [], incomplete: false };

		const known = await this.searchKnown(query, country);
		if (this.isEnough(known, query)) {
			return { items: known.map((row) => this.fromKnown(row).item), incomplete: false };
		}

		let geocoded: GeocodedBuilding[];
		try {
			geocoded = await this.geocoder.search(query.words.join(' '), country);
		} catch (error) {
			if (!(error instanceof ServiceUnavailableException) || known.length === 0) throw error;
			return { items: known.map((row) => this.fromKnown(row).item), incomplete: true };
		}
		return { items: await this.merge(known, geocoded, query), incomplete: false };
	}

	/** With 40, 44 and 46 known, "Złota 4" must still offer number 4. */
	private isEnough(known: KnownBuilding[], query: SearchQuery): boolean {
		return (
			known.length >= ENOUGH_RESULTS &&
			(query.houseNumbers.length === 0 ||
				known.some((row) => this.hasTypedNumber(row.houseNumber, query)))
		);
	}

	private async merge(
		known: KnownBuilding[],
		geocoded: GeocodedBuilding[],
		query: SearchQuery,
	): Promise<SearchResponse['items']> {
		const ids = await this.buildings.findExisting(this.em, geocoded);
		const seenIds = new Set(known.map((row) => row.id));
		const missing = ids.filter((id) => id !== undefined).filter((id) => !seenIds.has(id));
		const extra = new Map((await this.findKnown(missing)).map((row) => [row.id, row]));

		const suggestions = known.map((row) => this.fromKnown(row));
		const seenAddresses = new Set(
			[...known, ...extra.values()].map((row) => row.address.toLowerCase()),
		);
		geocoded.forEach((building, i) => {
			const id = ids[i];
			if (id) {
				const row = extra.get(id);
				if (!row || seenIds.has(id)) return;
				seenIds.add(id);
				suggestions.push(this.fromKnown(row));
				return;
			}
			// OSM often has one house twice: as a building and as an address point.
			const address = building.address.toLowerCase();
			if (seenAddresses.has(address)) return;
			seenAddresses.add(address);
			suggestions.push(this.fromGeocoded(building));
		});

		const rank = ({ houseNumber }: Suggestion) => (this.hasTypedNumber(houseNumber, query) ? 0 : 1);
		return suggestions
			.toSorted((a, b) => rank(a) - rank(b))
			.slice(0, MAX_RESULTS)
			.map(({ item }) => item);
	}

	private hasTypedNumber(houseNumber: string | null, query: SearchQuery): boolean {
		return houseNumber !== null && query.houseNumbers.includes(houseNumber.toLowerCase());
	}

	private fromKnown({ id, address, houseNumber, reviewCount }: KnownBuilding): Suggestion {
		return { houseNumber, item: { address, building: { id }, reviewCount } };
	}

	private fromGeocoded(building: GeocodedBuilding): Suggestion {
		const { source, externalId, location, address, houseNumber } = building;
		return {
			houseNumber,
			item: { address, building: { source, externalId, location }, reviewCount: 0 },
		};
	}

	/** Each word must start a word of the address, so it works while typing. */
	private async searchKnown(
		{ words, houseNumbers }: SearchQuery,
		country: SupportedCountry,
	): Promise<KnownBuilding[]> {
		// `search_text()` puts a space before the word, as before every word in the column.
		const matches = words.map(() => `and b.address_search like '%' || search_text(?) || '%'`);
		return this.selectKnown(
			`b.country_code = ? ${matches.join(' ')}
			order by coalesce(lower(b.house_number) in (select jsonb_array_elements_text(?::jsonb)), false) desc,
				"reviewCount" desc, b.address, b.id
			limit ${MAX_RESULTS}`,
			[country, ...words.map(escapeLike), JSON.stringify(houseNumbers)],
		);
	}

	private async findKnown(ids: string[]): Promise<KnownBuilding[]> {
		if (ids.length === 0) return [];
		return this.selectKnown('b.id in (select jsonb_array_elements_text(?::jsonb)::uuid)', [
			JSON.stringify(ids),
		]);
	}

	private selectKnown(condition: string, params: unknown[]): Promise<KnownBuilding[]> {
		return this.em.execute<KnownBuilding[]>(
			`select b.id, b.address, b.house_number as "houseNumber", (
					select count(*)::int from reviews r
					where r.building_id = b.id and r.status = 'published'
				) as "reviewCount"
			from buildings b
			where ${condition}`,
			params,
		);
	}
}
