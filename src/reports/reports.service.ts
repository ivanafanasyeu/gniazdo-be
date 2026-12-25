import { LockMode, UniqueConstraintViolationException } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';

import type { ErrorPayload } from '../errors/error-response.js';
import { Mailer } from '../mail/mailer.js';
import { reportDecisionMessage } from '../mail/messages/report-decision.js';
import { reportReceivedMessage } from '../mail/messages/report-received.js';
import { reviewRemovedMessage } from '../mail/messages/review-removed.js';
import { ReviewSchema } from '../reviews/review.entity.js';
import { type Language, toLanguage } from '../users/languages.js';
import type { User } from '../users/user.js';
import { type ReportEntity, type ReportReason, ReportSchema } from './report.entity.js';
import type { CreateReport } from './report.schemas.js';

export type Decision = { decision: 'keep' } | { decision: 'remove'; ground: ReportReason };

export interface ResolveResult {
	reviewId: string;
	resolved: number;
	authorNotified: boolean;
	reportersNotified: number;
	/** Each failed email, by who it was for; the decision itself is saved. */
	failures: string[];
}

const LIST_LIMIT = 200;

/** decisions/0025 */
@Injectable()
export class ReportsService {
	private readonly logger = new Logger(ReportsService.name);

	constructor(
		private readonly em: EntityManager,
		private readonly mailer: Mailer,
	) {}

	async create(
		reviewId: string,
		input: CreateReport,
		reporter: User | null,
	): Promise<{ id: string; confirmationSent: boolean }> {
		const em = this.em.fork();
		const review = await em.findOne(
			ReviewSchema,
			{ id: reviewId, status: 'published' },
			{ populate: ['building'] },
		);
		if (!review) {
			const payload: ErrorPayload = { message: 'Review not found', code: 'REVIEW_NOT_FOUND' };
			throw new NotFoundException(payload);
		}
		if (reporter && review.user.id === reporter.id) {
			const payload: ErrorPayload = {
				message: 'You can’t report your own review',
				code: 'OWN_REVIEW',
			};
			throw new ForbiddenException(payload);
		}

		const email = reporter ? null : (input.email ?? null);
		const report = em.create(ReportSchema, {
			review,
			reporter: reporter?.id ?? null,
			reporterEmail: email,
			reporterLanguage: email ? (input.language ?? 'en') : null,
			reason: input.reason,
			details: input.details || null,
		});
		try {
			await em.flush();
		} catch (error) {
			if (error instanceof UniqueConstraintViolationException) {
				const payload: ErrorPayload = {
					message: 'You have already reported this review',
					code: 'REPORT_EXISTS',
				};
				throw new ConflictException(payload);
			}
			throw error;
		}

		const to = reporter ?? (email ? { email, language: input.language ?? 'en' } : null);
		if (!to) return { id: report.id, confirmationSent: false };
		try {
			await this.mailer.send({
				to: to.email,
				...reportReceivedMessage(to.language, { address: review.building.address }),
			});
			return { id: report.id, confirmationSent: true };
		} catch (error) {
			// The report is saved and counts; a lost confirmation must not turn it into an error.
			this.logger.error({ err: error, reportId: report.id }, 'Report confirmation not sent');
			return { id: report.id, confirmationSent: false };
		}
	}

	async list(options: { all: boolean }): Promise<ReportEntity[]> {
		return this.em.fork().find(ReportSchema, options.all ? {} : { status: 'open' }, {
			orderBy: { createdAt: options.all ? 'desc' : 'asc' },
			limit: LIST_LIMIT,
			populate: ['review.building'],
		});
	}

	async show(id: string): Promise<{ report: ReportEntity; others: ReportEntity[] }> {
		const em = this.em.fork();
		const report = await em.findOne(
			ReportSchema,
			{ id },
			{ populate: ['review.building', 'review.user'] },
		);
		if (!report) throw new Error(`No report ${id}`);
		const others = await em.find(
			ReportSchema,
			{ review: report.review, id: { $ne: id } },
			{ orderBy: { createdAt: 'asc' } },
		);
		return { report, others };
	}

	/** Decides every open report on the review at once: they are all about the same text. */
	async resolve(reportId: string, decision: Decision, statement: string): Promise<ResolveResult> {
		const em = this.em.fork();
		const { review, reports } = await em.transactional(async (tx) => {
			const report = await tx.findOne(ReportSchema, { id: reportId });
			if (!report) throw new Error(`No report ${reportId}`);
			const review = await tx.findOneOrFail(
				ReviewSchema,
				{ id: report.review.id },
				{ lockMode: LockMode.PESSIMISTIC_WRITE },
			);
			const open = await tx.find(
				ReportSchema,
				{ review, status: 'open' },
				{ populate: ['reporter'], orderBy: { createdAt: 'asc' } },
			);
			if (open.length === 0) throw new Error(`Report ${reportId} is already resolved`);

			const removed = decision.decision === 'remove';
			for (const each of open) {
				tx.assign(each, {
					status: removed ? 'resolved_removed' : 'resolved_kept',
					ground: removed ? decision.ground : null,
					statementOfReasons: statement,
					resolvedAt: new Date(),
				});
			}
			if (removed) review.status = 'removed';
			await tx.flush();
			return { review, reports: open };
		});

		const [loaded] = await em.populate([review], ['building', 'user']);
		const { address } = loaded.building;
		const result: ResolveResult = {
			reviewId: review.id,
			resolved: reports.length,
			authorNotified: false,
			reportersNotified: 0,
			failures: [],
		};

		if (decision.decision === 'remove') {
			const author = loaded.user;
			const language = toLanguage(author.language);
			try {
				await this.mailer.send({
					to: author.email,
					...reviewRemovedMessage(language, { address, ground: decision.ground, statement }),
				});
				result.authorNotified = true;
			} catch {
				result.failures.push(`author of review ${review.id}`);
			}
		}

		for (const report of reports) {
			const to = this.contactOf(report);
			if (!to) continue;
			const message = reportDecisionMessage(to.language, {
				address,
				removed: decision.decision === 'remove',
				statement,
			});
			try {
				await this.mailer.send({ to: to.email, ...message });
				result.reportersNotified++;
				// Kept only to send this decision (decisions/0025).
				if (report.reporterEmail) {
					await em.nativeUpdate(ReportSchema, { id: report.id }, { reporterEmail: null });
				}
			} catch {
				result.failures.push(`reporter of report ${report.id}`);
			}
		}
		return result;
	}

	private contactOf(report: ReportEntity): { email: string; language: Language } | null {
		if (report.reporter) {
			return { email: report.reporter.email, language: toLanguage(report.reporter.language) };
		}
		if (report.reporterEmail) {
			return { email: report.reporterEmail, language: toLanguage(report.reporterLanguage ?? 'en') };
		}
		return null;
	}
}
