import { defineEntity, type InferEntity, p } from '@mikro-orm/core';

import { ReviewSchema } from '../reviews/review.entity.js';
import { UserSchema } from '../users/user.entity.js';

export const REPORT_REASONS = ['personal_data', 'defamation', 'fake', 'spam', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_STATUSES = ['open', 'resolved_kept', 'resolved_removed'] as const;

export const MAX_REPORT_DETAILS_LENGTH = 2000;

/** Why each column exists: docs/data-model.md#reports, decisions/0025. */
export const ReportSchema = defineEntity({
	name: 'Report',
	tableName: 'reports',
	properties: {
		id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
		review: p.manyToOne(ReviewSchema).deleteRule('cascade'),
		// NULL: reported while signed out, or the reporter has since deleted their account.
		reporter: p
			.manyToOne(UserSchema)
			.fieldName('reporter_user_id')
			.nullable()
			.deleteRule('set null'),
		// Signed out only, and cleared once the decision is sent (decisions/0025).
		reporterEmail: p.text().nullable(),
		reporterLanguage: p.string().length(5).nullable(),
		reason: p.enum(REPORT_REASONS).nativeEnumName('report_reason'),
		details: p.text().nullable(),
		status: p.enum(REPORT_STATUSES).nativeEnumName('report_status').default('open'),
		// The rule a removal rests on; may differ from what the reporter chose.
		ground: p.enum(REPORT_REASONS).nativeEnumName('report_reason').nullable(),
		// Written by the admin; sent to the reporters, and to the author on removal (DSA Art. 17).
		statementOfReasons: p.text().nullable(),
		createdAt: p
			.datetime()
			.columnType('timestamptz')
			.defaultRaw('now()')
			.onCreate(() => new Date()),
		resolvedAt: p.datetime().columnType('timestamptz').nullable(),
	},
	indexes: [
		{
			name: 'idx_reports_open',
			expression: `create index "idx_reports_open" on "reports" ("review_id", "created_at") where "status" = 'open'`,
		},
	],
	uniques: [
		{
			name: 'uniq_reports_open_reporter',
			expression: `create unique index "uniq_reports_open_reporter" on "reports" ("review_id", "reporter_user_id") where "status" = 'open'`,
		},
	],
	checks: [
		{
			name: 'reports_reporter_email_check',
			expression: 'reporter_email is null or reporter_user_id is null',
		},
		{
			name: 'reports_details_check',
			expression: `char_length(details) <= ${MAX_REPORT_DETAILS_LENGTH}`,
		},
		{
			name: 'reports_resolved_check',
			expression: "(status = 'open') = (resolved_at is null and statement_of_reasons is null)",
		},
		{
			name: 'reports_ground_check',
			expression: "(status = 'resolved_removed') = (ground is not null)",
		},
	],
});

export type ReportEntity = InferEntity<typeof ReportSchema>;
