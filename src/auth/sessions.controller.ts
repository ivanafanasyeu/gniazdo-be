import {
	CurrentSession,
	CurrentUser,
	SessionService,
	type SessionRecord,
	SignInService,
} from '@nestjs/authentication';
import { Controller, Delete, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { z } from 'zod';

import type { User } from '../users/user.js';

export interface SessionResponse {
	id: string;
	createdAt: Date;
	lastActiveAt: Date;
	expiresAt: Date;
	/** The session of the browser making this request. */
	current: boolean;
	userAgent?: string;
}

const sessionIdSchema = z.string().regex(/^[\w-]{16,128}$/);

@Controller('auth/sessions')
export class SessionsController {
	constructor(
		private readonly sessions: SessionService,
		private readonly signInService: SignInService,
	) {}

	@Get()
	async list(
		@CurrentUser() user: User,
		@CurrentSession() current: SessionRecord,
	): Promise<SessionResponse[]> {
		const sessions = await this.sessions.list(user.id);
		return sessions
			.map((s) => ({
				id: s.id,
				createdAt: s.createdAt,
				lastActiveAt: s.lastActiveAt,
				expiresAt: s.expiresAt,
				current: s.id === current?.id,
				...(typeof s.metadata?.userAgent === 'string' && { userAgent: s.metadata.userAgent }),
			}))
			.sort((a, b) => b.lastActiveAt.getTime() - a.lastActiveAt.getTime());
	}

	// Declared before `:id`: Express matches routes in order.
	@Post('sign-out-everywhere')
	@HttpCode(204)
	async signOutEverywhere(@CurrentUser() user: User): Promise<void> {
		await this.signInService.signOutEverywhere(user.id);
	}

	/** Also 404 for another user's session: doesn't reveal that it exists. */
	@Delete(':id')
	@HttpCode(204)
	async revoke(
		@CurrentUser() user: User,
		@Param('id', { schema: sessionIdSchema }) id: string,
	): Promise<void> {
		if (!(await this.sessions.revoke(id, { userId: user.id }))) {
			throw new NotFoundException({ message: 'Session not found', code: 'SESSION_NOT_FOUND' });
		}
	}
}
