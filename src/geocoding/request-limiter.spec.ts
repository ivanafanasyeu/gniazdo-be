import { RequestLimiter } from './request-limiter.js';

describe('RequestLimiter', () => {
	const wait = vi.fn(async (_ms: number) => {});

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		wait.mockClear();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('spaces requests out, and refuses what would wait too long', async () => {
		const limiter = new RequestLimiter(
			{ intervalMs: 1_000, maxPerDay: 100, maxWaitMs: 2_000 },
			wait,
		);
		const results = await Promise.all([1, 2, 3, 4].map(() => limiter.acquire()));
		expect(results).toEqual([true, true, true, false]);
		expect(wait.mock.calls).toEqual([[1_000], [2_000]]);

		vi.advanceTimersByTime(3_000);
		expect(await limiter.acquire()).toBe(true);
		expect(wait).toHaveBeenCalledTimes(2);
	});

	it('stops at the daily limit until the next day', async () => {
		const limiter = new RequestLimiter({ intervalMs: 0, maxPerDay: 2, maxWaitMs: 0 }, wait);
		expect(await limiter.acquire()).toBe(true);
		expect(await limiter.acquire()).toBe(true);
		expect(await limiter.acquire()).toBe(false);

		vi.advanceTimersByTime(24 * 60 * 60 * 1000);
		expect(await limiter.acquire()).toBe(true);
	});
});
