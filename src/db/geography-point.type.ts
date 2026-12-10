import { Type } from '@mikro-orm/core';

export interface GeoPoint {
	lat: number;
	lng: number;
}

export class GeographyPointType extends Type<GeoPoint, string> {
	// WKT and GeoJSON are both x y, i.e. longitude first.
	override convertToDatabaseValue(value: GeoPoint): string {
		return `SRID=4326;POINT(${value.lng} ${value.lat})`;
	}

	override convertToDatabaseValueSQL(key: string): string {
		return `ST_GeogFromText(${key})`;
	}

	override convertToJSValueSQL(key: string): string {
		return `ST_AsGeoJSON(${key})`;
	}

	override convertToJSValue(value: string | GeoPoint): GeoPoint {
		if (typeof value !== 'string') return value;
		const [lng, lat] = (JSON.parse(value) as { coordinates: [number, number] }).coordinates;
		return { lat, lng };
	}

	override compareAsType(): string {
		return 'string';
	}

	override getColumnType(): string {
		return 'geography(Point, 4326)';
	}
}
