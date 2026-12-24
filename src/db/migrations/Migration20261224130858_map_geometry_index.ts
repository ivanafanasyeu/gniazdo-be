import { Migration } from '@mikro-orm/migrations';

export class Migration20261224130858_map_geometry_index extends Migration {
	override name = 'Migration20261224130858_map_geometry_index';

	override up(): void | Promise<void> {
		this.addSql(
			`create index "idx_buildings_location_geom" on "buildings" using gist (("location"::geometry));`,
		);
	}

	override down(): void | Promise<void> {
		this.addSql(`drop index "idx_buildings_location_geom";`);
	}
}
