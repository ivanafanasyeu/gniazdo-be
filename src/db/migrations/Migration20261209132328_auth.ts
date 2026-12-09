import { Migration } from '@mikro-orm/migrations';

export class Migration20261209132328_auth extends Migration {
	override name = 'Migration20261209132328_auth';

	override up(): void | Promise<void> {
		this.addSql(
			`create table "users" ("id" uuid not null default gen_random_uuid(), "email" text not null, "password_hash" text not null, "language" varchar(5) not null default 'en', "email_verified_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), primary key ("id"));`,
		);
		this.addSql(`alter table "users" add constraint "users_email_unique" unique ("email");`);

		this.addSql(
			`create table "sessions" ("id" text not null, "user_id" uuid not null, "created_at" timestamptz not null, "expires_at" timestamptz not null, "last_active_at" timestamptz not null, "mfa" text null, "metadata" jsonb null, primary key ("id"));`,
		);
		this.addSql(`create index "sessions_user_id_index" on "sessions" ("user_id");`);
		this.addSql(`create index "sessions_expires_at_index" on "sessions" ("expires_at");`);

		this.addSql(
			`create table "email_tokens" ("id" text not null, "purpose" text not null, "user_id" uuid not null, "email" text not null, "fingerprint" text null, "created_at" timestamptz not null, "expires_at" timestamptz not null, primary key ("id"));`,
		);
		this.addSql(`create index "email_tokens_expires_at_index" on "email_tokens" ("expires_at");`);
		this.addSql(
			`create index "email_tokens_user_id_purpose_index" on "email_tokens" ("user_id", "purpose");`,
		);

		this.addSql(
			`alter table "sessions" add constraint "sessions_user_id_foreign" foreign key ("user_id") references "users" ("id") on delete cascade;`,
		);

		this.addSql(
			`alter table "email_tokens" add constraint "email_tokens_user_id_foreign" foreign key ("user_id") references "users" ("id") on delete cascade;`,
		);
	}

	override down(): void | Promise<void> {
		this.addSql(`alter table "sessions" drop constraint "sessions_user_id_foreign";`);
		this.addSql(`alter table "email_tokens" drop constraint "email_tokens_user_id_foreign";`);

		this.addSql(`drop table if exists "users" cascade;`);
		this.addSql(`drop table if exists "sessions" cascade;`);
		this.addSql(`drop table if exists "email_tokens" cascade;`);
	}
}
