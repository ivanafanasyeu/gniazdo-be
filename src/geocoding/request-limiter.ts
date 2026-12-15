import { setTimeout as sleep } from 'node:timers/promises';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RequestLimits {
	intervalMs: number;
	maxPerDay: number;
	maxWaitMs: number;
}

/** Per process: several instances each get the full allowance. */
export class RequestLimiter {
	private nextSlot = 0;
	private dayStart = 0;
	private usedToday = 0;

	constructor(
		private readonly limits: RequestLimits,
		private readonly wait: (ms: number) => Promise<unknown> = sleep,
	) {}

	/** Resolves when the request may be sent, or to `false` when it must not be. */
	async acquire(maxWaitMs = this.limits.maxWaitMs): Promise<boolean> {
		const now = Date.now();
		if (now - this.dayStart >= DAY_MS) {
			this.dayStart = now;
			this.usedToday = 0;
		}
		const slot = Math.max(now, this.nextSlot);
		if (this.usedToday >= this.limits.maxPerDay || slot - now > maxWaitMs) return false;

		this.usedToday++;
		this.nextSlot = slot + this.limits.intervalMs;
		if (slot > now) await this.wait(slot - now);
		return true;
	}
}
