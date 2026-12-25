import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiAcceptedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';

import { OptionalAuth } from '../auth/optional-auth.decorator.js';
import { ApiErrorResponses } from '../errors/api-error-responses.js';
import { RATE_LIMITS } from '../rate-limit/limits.js';
import type { User } from '../users/user.js';
import {
	type CreateReport,
	createReportSchema,
	type ReportReceived,
	reportReceivedSchema,
} from './report.schemas.js';
import { ReportsService } from './reports.service.js';

/** DSA Art. 16: anyone can report, signed in or not (decisions/0025). */
@ApiTags('reports')
@Controller()
export class ReportsController {
	constructor(private readonly reports: ReportsService) {}

	@Throttle(RATE_LIMITS.report)
	@Post('reviews/:id/reports')
	@HttpCode(202)
	@OptionalAuth()
	@ApiOperation({ summary: 'Report a review to the moderators' })
	@ApiAcceptedResponse({
		standardSchema: reportReceivedSchema,
		description:
			'Saved for a moderator. A confirmation goes to the account’s email, or to `email` when signed out, if given.',
	})
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED',
		403: 'OWN_REVIEW',
		404: 'REVIEW_NOT_FOUND, also when it is not published',
		409: 'REPORT_EXISTS: you already have an open report on this review',
	})
	async reportReview(
		@CurrentUser() user: User | null,
		@Param('id', { schema: z.uuid() }) id: string,
		@Body({ schema: createReportSchema }) body: CreateReport,
	): Promise<ReportReceived> {
		return { id: await this.reports.create(id, body, user) };
	}
}
