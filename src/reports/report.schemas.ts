import { z } from 'zod';

import { emailSchema } from '../auth/auth.schemas.js';
import { languageSchema } from '../users/languages.js';
import { MAX_REPORT_DETAILS_LENGTH, REPORT_REASONS } from './report.entity.js';

export const createReportSchema = z
	.object({
		reason: z.enum(REPORT_REASONS),
		details: z
			.string()
			.trim()
			.max(MAX_REPORT_DETAILS_LENGTH)
			// PostgreSQL text can't hold it.
			.refine((text) => !text.includes('\0'), 'Invalid character')
			.nullish()
			.meta({ description: 'What is wrong and where. Required for `other`.' }),
		email: emailSchema.nullish().meta({
			description:
				'Signed out only, optional: where to confirm the report and send the decision. Ignored when signed in: the account’s email is used.',
		}),
		language: languageSchema.optional().meta({
			description: 'Signed out only: the language of those emails. Default `en`.',
		}),
		// DSA Art. 16(2)(d).
		goodFaith: z.literal(true).meta({
			description: 'The reporter confirms that the report is accurate and made in good faith',
		}),
	})
	.superRefine((report, ctx) => {
		if (report.reason === 'other' && !report.details) {
			ctx.addIssue({ code: 'custom', path: ['details'], message: 'Required for `other`' });
		}
	})
	.meta({ id: 'CreateReportRequest' });
export type CreateReport = z.infer<typeof createReportSchema>;

export const reportReceivedSchema = z
	.object({
		id: z.uuid(),
		confirmationSent: z.boolean().meta({
			description:
				'An email confirming the report was sent: false when signed out without `email`, or when sending failed',
		}),
	})
	.meta({ id: 'ReportReceived' });
export type ReportReceived = z.infer<typeof reportReceivedSchema>;
