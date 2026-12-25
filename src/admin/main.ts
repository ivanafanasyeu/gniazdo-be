// `pnpm admin <command>` (decisions/0023). Over SSH in production; see USAGE.
import { NestFactory } from '@nestjs/core';

import type { ReportEntity } from '../reports/report.entity.js';
import { ReportsService } from '../reports/reports.service.js';
import { AdminModule } from './admin.module.js';
import { type Command, parseCommand, USAGE, UsageError } from './commands.js';

const day = (date: Date) => date.toISOString().slice(0, 10);

function contact(report: ReportEntity): string {
	if (report.reporter) return 'account';
	return report.reporterEmail ? 'email' : 'none';
}

function reportLine(report: ReportEntity): string {
	const decided = report.resolvedAt ? ` → ${report.status} ${day(report.resolvedAt)}` : '';
	return `  ${report.id}  ${day(report.createdAt)}  ${report.reason}  contact: ${contact(report)}${decided}`;
}

async function run(command: Command, reports: ReportsService): Promise<void> {
	switch (command.name) {
		case 'reports:list': {
			const list = await reports.list({ all: command.all });
			if (list.length === 0) {
				console.log(command.all ? 'No reports.' : 'No open reports.');
				return;
			}
			const byReview = new Map<string, ReportEntity[]>();
			for (const report of list) {
				byReview.set(report.review.id, [...(byReview.get(report.review.id) ?? []), report]);
			}
			for (const [reviewId, group] of byReview) {
				const { review } = group[0];
				console.log(`Review ${reviewId} (${review.status}), ${review.building.address}`);
				for (const report of group) console.log(reportLine(report));
			}
			return;
		}
		case 'reports:show': {
			const { report, others } = await reports.show(command.id);
			const { review } = report;
			console.log(`Report ${report.id}, ${report.status}`);
			console.log(`  reason: ${report.reason}`);
			console.log(`  details: ${report.details ?? '—'}`);
			console.log(`  reported: ${report.createdAt.toISOString()}, contact: ${contact(report)}`);
			if (report.resolvedAt) {
				console.log(
					`  decided: ${report.resolvedAt.toISOString()}, ground: ${report.ground ?? '—'}`,
				);
				console.log(`  statement: ${report.statementOfReasons}`);
			}
			console.log('');
			console.log(`Review ${review.id}, ${review.status}, ${review.building.address}`);
			console.log(`  author's language: ${review.user.language}`);
			if (review.updatedAt > report.createdAt) console.log('  edited after this report');
			console.log(
				`  lived: ${review.livedFrom} – ${review.livedTo ?? 'now'}, floor ${review.floor}`,
			);
			console.log('  description:');
			console.log(review.description ?? '  —');
			if (others.length > 0) {
				console.log('');
				console.log('Other reports on this review:');
				for (const other of others) console.log(reportLine(other));
			}
			return;
		}
		case 'reports:resolve': {
			const result = await reports.resolve(command.id, command.decision, command.statement);
			console.log(
				`Review ${result.reviewId}: ${result.resolved} report(s) resolved (${command.decision.decision}).`,
			);
			if (command.decision.decision === 'remove') {
				console.log(`Author notified: ${result.authorNotified ? 'yes' : 'no'}.`);
			}
			console.log(`Reporters notified: ${result.reportersNotified}.`);
			for (const failure of result.failures) console.error(`Email not sent: ${failure}`);
			if (result.failures.length > 0) process.exitCode = 1;
			return;
		}
	}
}

let command: Command;
try {
	command = parseCommand(process.argv.slice(2));
} catch (error) {
	if (!(error instanceof UsageError)) throw error;
	console.error(`${error.message}\n\n${USAGE}`);
	process.exit(2);
}

const app = await NestFactory.createApplicationContext(AdminModule, { logger: ['error', 'warn'] });
try {
	await run(command, app.get(ReportsService));
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
} finally {
	await app.close();
}
