import { parseArgs } from 'node:util';

import { z } from 'zod';

import { REPORT_REASONS } from '../reports/report.entity.js';
import type { Decision } from '../reports/reports.service.js';

export const USAGE = `Usage: pnpm admin <command>

  reports:list [--all]
      Open reports, oldest first (--all: every report, newest first).
  reports:show <report-id>
      The report, the review it is about and the review's other reports.
  reports:resolve <report-id> --keep --reason "<text>"
  reports:resolve <report-id> --remove --ground <${REPORT_REASONS.join('|')}> --reason "<text>"
      Decides every open report on that review. --reason goes to the reporters, and on --remove
      to the author as the statement of reasons: write it in the author's language (see reports:show).`;

export type Command =
	| { name: 'reports:list'; all: boolean }
	| { name: 'reports:show'; id: string }
	| { name: 'reports:resolve'; id: string; decision: Decision; statement: string };

export class UsageError extends Error {}

const idSchema = z.uuid();
const groundSchema = z.enum(REPORT_REASONS);

function id(positionals: string[]): string {
	const value = positionals[1];
	if (!value) throw new UsageError('Missing <report-id>');
	if (!idSchema.safeParse(value).success) throw new UsageError(`Not a report id: ${value}`);
	return value;
}

export function parseCommand(argv: string[]): Command {
	let parsed;
	try {
		parsed = parseArgs({
			args: argv,
			allowPositionals: true,
			strict: true,
			options: {
				all: { type: 'boolean', default: false },
				keep: { type: 'boolean', default: false },
				remove: { type: 'boolean', default: false },
				ground: { type: 'string' },
				reason: { type: 'string' },
			},
		});
	} catch (error) {
		throw new UsageError((error as Error).message);
	}
	const { values, positionals } = parsed;

	switch (positionals[0]) {
		case 'reports:list':
			return { name: 'reports:list', all: values.all };
		case 'reports:show':
			return { name: 'reports:show', id: id(positionals) };
		case 'reports:resolve': {
			const reportId = id(positionals);
			if (values.keep === values.remove) throw new UsageError('Give one of --keep or --remove');
			const statement = values.reason?.trim();
			if (!statement) throw new UsageError('--reason is required');
			if (values.keep) {
				if (values.ground) throw new UsageError('--ground goes with --remove only');
				return { name: 'reports:resolve', id: reportId, decision: { decision: 'keep' }, statement };
			}
			const ground = groundSchema.safeParse(values.ground);
			if (!ground.success) {
				throw new UsageError(`--ground must be one of ${REPORT_REASONS.join(', ')}`);
			}
			return {
				name: 'reports:resolve',
				id: reportId,
				decision: { decision: 'remove', ground: ground.data },
				statement,
			};
		}
		default:
			throw new UsageError(positionals[0] ? `Unknown command: ${positionals[0]}` : 'No command');
	}
}
