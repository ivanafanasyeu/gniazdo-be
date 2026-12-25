import { Migration } from '@mikro-orm/migrations';

export class Migration20261224200130_reports extends Migration {
	override name = 'Migration20261224200130_reports';

	override up(): void | Promise<void> {
		this.addSql(
			`create type "report_reason" as enum ('personal_data', 'defamation', 'fake', 'spam', 'other');`,
		);
		this.addSql(
			`create type "report_status" as enum ('open', 'resolved_kept', 'resolved_removed');`,
		);
		this.addSql(
			`create table "reports" ("id" uuid not null default gen_random_uuid(), "review_id" uuid not null, "reporter_user_id" uuid null, "reporter_email" text null, "reporter_language" varchar(5) null, "reason" "report_reason" not null, "details" text null, "status" "report_status" not null default 'open', "ground" "report_reason" null, "statement_of_reasons" text null, "created_at" timestamptz not null default now(), "resolved_at" timestamptz null, primary key ("id"));`,
		);
		this.addSql(
			`create index "idx_reports_open" on "reports" ("review_id", "created_at") where "status" = 'open';`,
		);
		this.addSql(
			`create unique index "uniq_reports_open_reporter" on "reports" ("review_id", "reporter_user_id") where "status" = 'open';`,
		);

		this.addSql(
			`alter table "reports" add constraint "reports_review_id_foreign" foreign key ("review_id") references "reviews" ("id") on delete cascade;`,
		);
		this.addSql(
			`alter table "reports" add constraint "reports_reporter_user_id_foreign" foreign key ("reporter_user_id") references "users" ("id") on delete set null;`,
		);
		this.addSql(
			`alter table "reports" add constraint "reports_reporter_email_check" check (reporter_email is null or reporter_user_id is null);`,
		);
		this.addSql(
			`alter table "reports" add constraint "reports_details_check" check (char_length(details) <= 2000);`,
		);
		this.addSql(
			`alter table "reports" add constraint "reports_resolved_check" check ((status = 'open') = (resolved_at is null and statement_of_reasons is null));`,
		);
		this.addSql(
			`alter table "reports" add constraint "reports_ground_check" check ((status = 'resolved_removed') = (ground is not null));`,
		);
	}

	override down(): void | Promise<void> {
		this.addSql(`drop table if exists "reports" cascade;`);

		this.addSql(`drop type "report_reason";`);
		this.addSql(`drop type "report_status";`);
	}
}
