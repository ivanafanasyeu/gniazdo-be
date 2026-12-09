import {
	CurrentSession,
	CurrentUser,
	SessionService,
	type SessionRecord,
	SignInService,
} from '@nestjs/authentication';
import { Controller, Delete, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

import { ApiErrorResponses } from '../errors/api-error-responses.js';
import type { User } from '../users/user.js';

export const sessionResponseSchema = z
	.object({
		id: z.string(),
		createdAt: z.iso.datetime(),
		lastActiveAt: z.iso.datetime(),
		expiresAt: z.iso.datetime(),
		current: z.boolean().meta({ description: 'The session of the browser making this request' }),
		userAgent: z.string().optional(),
	})
	.meta({ id: 'Session' });
export type SessionResponse = z.infer<typeof sessionResponseSchema>;

const sessionIdSchema = z.string().regex(/^[\w-]{16,128}$/);

@ApiTags('sessions')
@Controller('auth/sessions')
export class SessionsController {
	constructor(
		private readonly sessions: SessionService,
		private readonly signInService: SignInService,
	) {}

	@Get()
	@ApiOperation({ summary: "List the user's active sessions" })
	@ApiOkResponse({
		standardSchema: z.array(sessionResponseSchema),
		description: 'Newest activity first',
	})
	@ApiErrorResponses({ 401: 'Not signed in' })
	async listSessions(
		@CurrentUser() user: User,
		@CurrentSession() current: SessionRecord,
	): Promise<SessionResponse[]> {
		const sessions = await this.sessions.list(user.id);
		return sessions
			.toSorted((a, b) => b.lastActiveAt.getTime() - a.lastActiveAt.getTime())
			.map((s) => ({
				id: s.id,
				createdAt: s.createdAt.toISOString(),
				lastActiveAt: s.lastActiveAt.toISOString(),
				expiresAt: s.expiresAt.toISOString(),
				current: s.id === current?.id,
				...(typeof s.metadata?.userAgent === 'string' && { userAgent: s.metadata.userAgent }),
			}));
	}

	// Declared before `:id`: Express matches routes in order.
	@Post('sign-out-everywhere')
	@HttpCode(204)
	@ApiOperation({ summary: 'Sign out every browser' })
	@ApiNoContentResponse({ description: 'Every session ended, this one included' })
	@ApiErrorResponses({ 401: 'Not signed in' })
	async signOutEverywhere(@CurrentUser() user: User): Promise<void> {
		await this.signInService.signOutEverywhere(user.id);
	}

	/** Also 404 for another user's session: doesn't reveal that it exists. */
	@Delete(':id')
	@HttpCode(204)
	@ApiOperation({ summary: 'End one session' })
	@ApiNoContentResponse({ description: 'Session ended' })
	@ApiErrorResponses({ 400: 'VALIDATION_FAILED', 401: 'Not signed in', 404: 'SESSION_NOT_FOUND' })
	async revokeSession(
		@CurrentUser() user: User,
		@Param('id', { schema: sessionIdSchema }) id: string,
	): Promise<void> {
		if (!(await this.sessions.revoke(id, { userId: user.id }))) {
			throw new NotFoundException({ message: 'Session not found', code: 'SESSION_NOT_FOUND' });
		}
	}
}
