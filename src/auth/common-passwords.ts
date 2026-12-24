import { readFileSync } from 'node:fs';

import { Injectable } from '@nestjs/common';

// Next to this file in src and, copied by nest-cli.json's assets, in dist.
const LIST = new URL('./common-passwords.txt', import.meta.url);

/** The list is stored the same way (common-passwords.NOTICE.md), so "Correct Horse…" matches. */
export function normalizePassword(password: string): string {
	return password.toLowerCase().replace(/\s/gu, '');
}

/**
 * Long passwords from public leak lists (decisions/0024). Checked here, never sent to an outside
 * service. Loaded once: about 16 000 entries.
 */
@Injectable()
export class CommonPasswords {
	private readonly list = new Set(readFileSync(LIST, 'utf8').split('\n').filter(Boolean));

	has(password: string): boolean {
		return this.list.has(normalizePassword(password));
	}
}
