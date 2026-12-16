interface Entry<T> {
	expiresAt: number;
	result: Promise<T>;
}

/** Holds promises, so identical simultaneous calls share one request. Failures aren't kept. */
export class PromiseCache<T> {
	private readonly entries = new Map<string, Entry<T>>();

	constructor(
		private readonly ttlMs: number,
		private readonly maxEntries: number,
	) {}

	get(key: string, load: () => Promise<T>): Promise<T> {
		const cached = this.entries.get(key);
		if (cached && cached.expiresAt > Date.now()) return cached.result;

		const result = load();
		this.set(key, result);
		result.catch(() => {
			if (this.entries.get(key)?.result === result) this.entries.delete(key);
		});
		return result;
	}

	set(key: string, result: Promise<T>): void {
		this.entries.delete(key);
		this.entries.set(key, { expiresAt: Date.now() + this.ttlMs, result });
		if (this.entries.size > this.maxEntries) {
			this.entries.delete(this.entries.keys().next().value!);
		}
	}
}
