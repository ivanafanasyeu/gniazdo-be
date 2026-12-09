import { Migration } from '@mikro-orm/migrations';

export class Migration20261203180132_init extends Migration {
	override name = 'Migration20261203180132_init';

	override up(): void {
		// `geography` columns (buildings.location). gen_random_uuid() is built in since PG13.
		this.addSql('create extension if not exists postgis;');
	}

	override down(): void {
		this.addSql('drop extension if exists postgis;');
	}
}
