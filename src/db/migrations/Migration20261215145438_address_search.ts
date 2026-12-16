import { Migration } from '@mikro-orm/migrations';

export class Migration20261215145438_address_search extends Migration {
	override name = 'Migration20261215145438_address_search';

	override up(): void | Promise<void> {
		this.addSql(`create extension if not exists unaccent with schema public;`);
		this.addSql(`create extension if not exists pg_trgm with schema public;`);
		// `unaccent()` isn't immutable, so a generated column can't call it directly. With the
		// dictionary named it depends only on the extension's rules file. After changing that file,
		// rewrite the column. Names are qualified because pg_restore runs with an empty search_path.
		this.addSql(
			`create function public.search_text(value text) returns text
				language sql immutable strict parallel safe
				return ' ' || regexp_replace(
					lower(public.unaccent('public.unaccent'::regdictionary, value)), '[\\s,.;()]+', ' ', 'g');`,
		);

		this.addSql(`alter table "buildings" drop column "address_search";`);
		this.addSql(
			`alter table "buildings" add "address_search" text generated always as (search_text(address)) stored null;`,
		);
		this.addSql(
			`create index "idx_buildings_address_search" on "buildings" using gin ("address_search" gin_trgm_ops);`,
		);
	}

	override down(): void | Promise<void> {
		this.addSql(`alter table "buildings" drop column "address_search";`);
		this.addSql(
			`alter table "buildings" add "address_search" tsvector generated always as (to_tsvector('simple', address)) stored null;`,
		);
		this.addSql(
			`create index "idx_buildings_address_search" on "buildings" using gin ("address_search");`,
		);
		this.addSql(`drop function public.search_text(text);`);
		this.addSql(`drop extension pg_trgm;`);
		this.addSql(`drop extension unaccent;`);
	}
}
