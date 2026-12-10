import { Migration } from '@mikro-orm/migrations';

export class Migration20261210103046_buildings extends Migration {
	override name = 'Migration20261210103046_buildings';

	override up(): void | Promise<void> {
		this.addSql(
			`create table "organizations" ("id" uuid not null default gen_random_uuid(), "name" text not null, "country_code" char(2) not null, "registration_id" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), primary key ("id"));`,
		);
		this.addSql(
			`alter table "organizations" add constraint "organizations_country_code_registration_id_unique" unique ("country_code", "registration_id");`,
		);

		this.addSql(
			`create table "buildings" ("id" uuid not null default gen_random_uuid(), "source" text not null, "external_id" text not null, "location" geography(Point, 4326) not null, "country_code" char(2) not null, "city" text null, "street" text null, "house_number" text null, "postal_code" varchar(10) null, "address" text not null, "address_search" tsvector generated always as (to_tsvector('simple', address)) stored null, "developer_id" uuid null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), primary key ("id"));`,
		);
		this.addSql(`create index "idx_buildings_country" on "buildings" ("country_code");`);
		this.addSql(
			`create index "idx_buildings_address_search" on "buildings" using gin ("address_search");`,
		);
		this.addSql(`create index "idx_buildings_location" on "buildings" using gist ("location");`);
		this.addSql(
			`alter table "buildings" add constraint "buildings_source_external_id_unique" unique ("source", "external_id");`,
		);

		this.addSql(
			`alter table "buildings" add constraint "buildings_developer_id_foreign" foreign key ("developer_id") references "organizations" ("id") on delete no action;`,
		);
	}

	override down(): void | Promise<void> {
		this.addSql(`alter table "buildings" drop constraint "buildings_developer_id_foreign";`);

		this.addSql(`drop table if exists "organizations" cascade;`);
		this.addSql(`drop table if exists "buildings" cascade;`);
	}
}
