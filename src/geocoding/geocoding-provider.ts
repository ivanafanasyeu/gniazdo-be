import type { GeoPoint } from '../db/geography-point.type.js';
import type { SupportedCountry } from './supported-countries.js';

export interface BuildingReference {
	/** OSM type and id, e.g. `W33068248`. */
	externalId: string;
	/** Where to look for it; the stored location comes from the provider. */
	location: GeoPoint;
}

export interface GeocodedBuilding {
	source: 'osm';
	externalId: string;
	location: GeoPoint;
	countryCode: string;
	city: string | null;
	street: string | null;
	houseNumber: string;
	postalCode: string | null;
	address: string;
}

export abstract class GeocodingProvider {
	/** `null` when there is no such building; 503 when the provider can't answer. */
	abstract findBuilding(reference: BuildingReference): Promise<GeocodedBuilding | null>;

	/** Suggestions while typing, best match first; 503 when the provider can't answer. */
	abstract search(query: string, country: SupportedCountry): Promise<GeocodedBuilding[]>;
}
