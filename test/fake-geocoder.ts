import {
	type BuildingReference,
	type GeocodedBuilding,
	GeocodingProvider,
} from '../src/geocoding/geocoding-provider.js';

export class FakeGeocoder extends GeocodingProvider {
	readonly calls: BuildingReference[] = [];
	readonly searches: string[] = [];
	private readonly buildings = new Map<string, GeocodedBuilding>();

	add(building: GeocodedBuilding): GeocodedBuilding {
		this.buildings.set(building.externalId, building);
		return building;
	}

	async findBuilding(reference: BuildingReference): Promise<GeocodedBuilding | null> {
		this.calls.push(reference);
		return this.buildings.get(reference.externalId) ?? null;
	}

	/** Every word anywhere in the address; accents matter, unlike in Photon. */
	async search(query: string, country: string): Promise<GeocodedBuilding[]> {
		this.searches.push(query);
		const words = query.toLowerCase().split(' ');
		return [...this.buildings.values()].filter(
			(building) =>
				building.countryCode === country &&
				words.every((word) => building.address.toLowerCase().includes(word)),
		);
	}
}
