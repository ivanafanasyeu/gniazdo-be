import { parseCommand, UsageError } from './commands.js';

const ID = '0b0e3c56-6f1c-4d55-9d0e-2f3b2c1a4e5f';

describe('parseCommand', () => {
	it('reports:list, open only unless --all', () => {
		expect(parseCommand(['reports:list'])).toEqual({ name: 'reports:list', all: false });
		expect(parseCommand(['reports:list', '--all'])).toEqual({ name: 'reports:list', all: true });
	});

	it('reports:show needs a report id', () => {
		expect(parseCommand(['reports:show', ID])).toEqual({ name: 'reports:show', id: ID });
		expect(() => parseCommand(['reports:show'])).toThrow(UsageError);
		expect(() => parseCommand(['reports:show', '42'])).toThrow('Not a report id');
	});

	it('reports:resolve --keep', () => {
		expect(parseCommand(['reports:resolve', ID, '--keep', '--reason', ' Fine. '])).toEqual({
			name: 'reports:resolve',
			id: ID,
			decision: { decision: 'keep' },
			statement: 'Fine.',
		});
	});

	it('reports:resolve --remove needs a known ground', () => {
		expect(
			parseCommand(['reports:resolve', ID, '--remove', '--ground', 'spam', '--reason', 'An ad.']),
		).toEqual({
			name: 'reports:resolve',
			id: ID,
			decision: { decision: 'remove', ground: 'spam' },
			statement: 'An ad.',
		});
		expect(() => parseCommand(['reports:resolve', ID, '--remove', '--reason', 'x'])).toThrow(
			'--ground must be one of',
		);
		expect(() =>
			parseCommand(['reports:resolve', ID, '--remove', '--ground', 'rude', '--reason', 'x']),
		).toThrow('--ground must be one of');
	});

	it('reports:resolve refuses an unclear decision', () => {
		expect(() => parseCommand(['reports:resolve', ID, '--reason', 'x'])).toThrow('one of --keep');
		expect(() =>
			parseCommand(['reports:resolve', ID, '--keep', '--remove', '--reason', 'x']),
		).toThrow('one of --keep');
		expect(() => parseCommand(['reports:resolve', ID, '--keep'])).toThrow('--reason is required');
		expect(() => parseCommand(['reports:resolve', ID, '--keep', '--reason', '  '])).toThrow(
			'--reason is required',
		);
		expect(() =>
			parseCommand(['reports:resolve', ID, '--keep', '--ground', 'spam', '--reason', 'x']),
		).toThrow('--ground goes with --remove only');
	});

	it('unknown commands and options', () => {
		expect(() => parseCommand([])).toThrow('No command');
		expect(() => parseCommand(['orgs:merge'])).toThrow('Unknown command');
		expect(() => parseCommand(['reports:list', '--force'])).toThrow(UsageError);
	});
});
