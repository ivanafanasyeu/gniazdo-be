import {
	type BuildingReference,
	type GeocodedBuilding,
	GeocodingProvider,
} from '../src/geocoding/geocoding-provider.js';

export class FakeGeocoder extends GeocodingProvider {
	readonly calls: BuildingReference[] = [];
	private readonly buildings = new Map<string, GeocodedBuilding>();

	add(building: GeocodedBuilding): GeocodedBuilding {
		this.buildings.set(building.externalId, building);
		return building;
	}

	async findBuilding(reference: BuildingReference): Promise<GeocodedBuilding | null> {
		this.calls.push(reference);
		return this.buildings.get(reference.externalId) ?? null;
	}
}
