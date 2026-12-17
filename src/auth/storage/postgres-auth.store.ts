import { EntityManager } from '@mikro-orm/postgresql';
import {
	AuthenticationStorage,
	type EmailTokenPurpose,
	type EmailTokenRecord,
	type EmailTokenStore,
	type MfaState,
	type SessionRecord,
	type SessionStore,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';

const DEFAULT_MAX_EMAIL_TOKENS = 100_000;

/** The package's purposes plus ours: the table and its rules are the same. */
export type StoredTokenPurpose = EmailTokenPurpose | 'account-deletion';

type StoredToken<P extends StoredTokenPurpose> = Omit<EmailTokenRecord, 'purpose'> & { purpose: P };

interface SessionRow {
	id: string;
	user_id: string;
	created_at: Date | string;
	expires_at: Date | string;
	last_active_at: Date | string;
	mfa: string | null;
	metadata: Record<string, unknown> | string | null;
}

interface EmailTokenRow {
	id: string;
	user_id: string;
	email: string;
	fingerprint: string | null;
	created_at: Date | string;
	expires_at: Date | string;
}

const date = (value: Date | string) => (value instanceof Date ? value : new Date(value));

function toSession(row: SessionRow): SessionRecord {
	const record: SessionRecord = {
		id: row.id,
		userId: row.user_id,
		createdAt: date(row.created_at),
		expiresAt: date(row.expires_at),
		lastActiveAt: date(row.last_active_at),
	};
	// Optional fields come back absent, never null (store contract).
	if (row.mfa != null) record.mfa = row.mfa as MfaState;
	if (row.metadata != null) {
		record.metadata = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;
	}
	return record;
}

function toEmailToken<P extends StoredTokenPurpose>(
	row: EmailTokenRow,
	purpose: P,
): StoredToken<P> {
	const record: StoredToken<P> = {
		id: row.id,
		purpose,
		userId: row.user_id,
		email: row.email,
		createdAt: date(row.created_at),
		expiresAt: date(row.expires_at),
	};
	if (row.fingerprint != null) record.fingerprint = row.fingerprint;
	return record;
}

/**
 * Plain SQL: every method the contract needs to be atomic is one statement (conditional UPDATE,
 * DELETE … RETURNING). Checked by `authenticationStoreContract()` in test/auth-store.e2e-spec.ts.
 */
@Injectable()
export class PostgresAuthStore implements SessionStore, EmailTokenStore {
	maxEmailTokens = DEFAULT_MAX_EMAIL_TOKENS;

	constructor(
		private readonly em: EntityManager,
		storage: AuthenticationStorage,
	) {
		storage.registerSource({ sessions: this, emailTokens: this });
	}

	private all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
		return this.em.getConnection().execute<T[]>(sql, params, 'all');
	}

	async getSession(id: string): Promise<SessionRecord | undefined> {
		const [row] = await this.all<SessionRow>('select * from sessions where id = ?', [id]);
		return row ? toSession(row) : undefined;
	}

	async createSession(record: SessionRecord): Promise<void> {
		// Keeps the table bounded.
		await this.all('delete from sessions where expires_at <= ?', [record.createdAt]);
		await this.all(
			`insert into sessions (id, user_id, created_at, expires_at, last_active_at, mfa, metadata)
			 values (?, ?, ?, ?, ?, ?, ?)`,
			[
				record.id,
				record.userId,
				record.createdAt,
				record.expiresAt,
				record.lastActiveAt,
				record.mfa ?? null,
				record.metadata ? JSON.stringify(record.metadata) : null,
			],
		);
	}

	async touchSession(id: string, lastActiveAt: Date): Promise<void> {
		await this.all('update sessions set last_active_at = ? where id = ? and last_active_at < ?', [
			lastActiveAt,
			id,
			lastActiveAt,
		]);
	}

	async deleteSession(id: string): Promise<boolean> {
		const rows = await this.all('delete from sessions where id = ? returning id', [id]);
		return rows.length > 0;
	}

	async listUserSessions(userId: string): Promise<SessionRecord[]> {
		const rows = await this.all<SessionRow>('select * from sessions where user_id = ?', [userId]);
		return rows.map(toSession);
	}

	async deleteUserSessions(userId: string): Promise<void> {
		await this.all('delete from sessions where user_id = ?', [userId]);
	}

	async saveEmailToken(record: StoredToken<StoredTokenPurpose>): Promise<void> {
		await this.all(
			`insert into email_tokens (id, purpose, user_id, email, fingerprint, created_at, expires_at)
			 values (?, ?, ?, ?, ?, ?, ?)`,
			[
				record.id,
				record.purpose,
				record.userId,
				record.email,
				record.fingerprint ?? null,
				record.createdAt,
				record.expiresAt,
			],
		);
		// Anyone can ask for links, so stay bounded: drop expired ones, then the earliest past the cap.
		await this.all('delete from email_tokens where expires_at <= ?', [record.createdAt]);
		await this.all(
			`delete from email_tokens where id in (
				select id from email_tokens order by expires_at desc, created_at desc offset ?
			)`,
			[this.maxEmailTokens],
		);
	}

	async consumeEmailToken<P extends StoredTokenPurpose>(
		id: string,
		purpose: P,
	): Promise<StoredToken<P> | undefined> {
		const [row] = await this.all<EmailTokenRow>(
			'delete from email_tokens where id = ? and purpose = ? returning *',
			[id, purpose],
		);
		return row ? toEmailToken(row, purpose) : undefined;
	}

	async deleteUserEmailTokens(userId: string, purpose: StoredTokenPurpose): Promise<void> {
		await this.all('delete from email_tokens where user_id = ? and purpose = ?', [userId, purpose]);
	}
}
