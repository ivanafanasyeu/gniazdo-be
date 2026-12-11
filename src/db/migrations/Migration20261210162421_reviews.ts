import { Migration } from '@mikro-orm/migrations';

export class Migration20261210162421_reviews extends Migration {
	override name = 'Migration20261210162421_reviews';

	override up(): void | Promise<void> {
		this.addSql(`create type "review_status" as enum ('published', 'held', 'removed');`);
		this.addSql(`create type "resident_type" as enum ('tenant', 'owner');`);
		this.addSql(`create type "building_side" as enum ('n', 's', 'e', 'w');`);
		this.addSql(
			`create table "reviews" ("id" uuid not null default gen_random_uuid(), "user_id" uuid not null, "building_id" uuid not null, "status" "review_status" not null default 'published', "managing_company_id" uuid null, "resident_type" "resident_type" not null, "lived_from" date not null, "lived_to" date null, "floor" int not null, "position" "building_side"[] not null, "description" text null, "noise_outside" smallint null, "noise_inside" smallint null, "comfort" smallint null, "payments" smallint null, "utilities_services" smallint null, "managing_company" smallint null, "parking" smallint null, "neighbours" smallint null, "facilities" smallint null, "temperature" smallint null, "transport" smallint null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), primary key ("id"));`,
		);
		this.addSql(
			`create index "idx_reviews_building_created" on "reviews" ("building_id", "created_at", "id");`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_user_id_building_id_unique" unique ("user_id", "building_id");`,
		);

		this.addSql(
			`create table "review_revisions" ("id" uuid not null default gen_random_uuid(), "review_id" uuid not null, "snapshot" jsonb not null, "created_at" timestamptz not null default now(), primary key ("id"));`,
		);
		this.addSql(
			`create index "idx_review_revisions_review" on "review_revisions" ("review_id", "created_at");`,
		);

		this.addSql(
			`alter table "reviews" add constraint "reviews_user_id_foreign" foreign key ("user_id") references "users" ("id") on delete cascade;`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_building_id_foreign" foreign key ("building_id") references "buildings" ("id") on delete no action;`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_managing_company_id_foreign" foreign key ("managing_company_id") references "organizations" ("id") on delete no action;`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_lived_from_check" check (extract(day from lived_from) = 1);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_lived_to_check" check (lived_to is null or (extract(day from lived_to) = 1 and lived_to >= lived_from));`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_floor_check" check (floor between 0 and 100);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_position_check" check (cardinality(position) <= 4);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_description_check" check (char_length(description) <= 3000);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_any_rating_check" check (num_nonnulls(noise_outside, noise_inside, comfort, payments, utilities_services, managing_company, parking, neighbours, facilities, temperature, transport) > 0);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_noise_outside_check" check (noise_outside between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_noise_inside_check" check (noise_inside between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_comfort_check" check (comfort between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_payments_check" check (payments between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_utilities_services_check" check (utilities_services between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_managing_company_check" check (managing_company between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_parking_check" check (parking between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_neighbours_check" check (neighbours between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_facilities_check" check (facilities between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_temperature_check" check (temperature between 1 and 5);`,
		);
		this.addSql(
			`alter table "reviews" add constraint "reviews_transport_check" check (transport between 1 and 5);`,
		);

		this.addSql(
			`alter table "review_revisions" add constraint "review_revisions_review_id_foreign" foreign key ("review_id") references "reviews" ("id") on delete cascade;`,
		);
	}

	override down(): void | Promise<void> {
		this.addSql(
			`alter table "review_revisions" drop constraint "review_revisions_review_id_foreign";`,
		);

		this.addSql(`drop table if exists "reviews" cascade;`);
		this.addSql(`drop table if exists "review_revisions" cascade;`);

		this.addSql(`drop type "review_status";`);
		this.addSql(`drop type "resident_type";`);
		this.addSql(`drop type "building_side";`);
	}
}
