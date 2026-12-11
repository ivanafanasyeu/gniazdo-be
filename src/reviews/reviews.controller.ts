import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
	ApiCreatedResponse,
	ApiOkResponse,
	ApiOperation,
	ApiQuery,
	ApiTags,
} from '@nestjs/swagger';
import { z } from 'zod';

import { OptionalAuth } from '../auth/optional-auth.decorator.js';
import { ApiErrorResponses } from '../errors/api-error-responses.js';
import type { User } from '../users/user.js';
import {
	type CreateReview,
	createReviewSchema,
	cursorSchema,
	limitSchema,
	type ReviewPage,
	reviewPageSchema,
	type ReviewResponse,
	reviewResponseSchema,
	toReviewResponse,
} from './review.schemas.js';
import { ReviewsService } from './reviews.service.js';

@ApiTags('reviews')
@Controller()
export class ReviewsController {
	constructor(private readonly reviews: ReviewsService) {}

	@Post('reviews')
	@Authenticate({ verifiedEmail: true })
	@ApiOperation({ summary: 'Post a review; the first one for an address adds the building' })
	@ApiCreatedResponse({
		standardSchema: reviewResponseSchema,
		description: '`published`, or `held` when the description contains an email or phone number',
	})
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED, BUILDING_NOT_RECOGNISED or COUNTRY_NOT_SUPPORTED',
		401: 'Not signed in',
		403: 'email_unverified',
		404: 'BUILDING_NOT_FOUND',
		409: 'REVIEW_EXISTS: one review per user and building',
		503: 'The address lookup is unavailable; try again later',
	})
	async createReview(
		@CurrentUser() user: User,
		@Body({ schema: createReviewSchema }) body: CreateReview,
	): Promise<ReviewResponse> {
		return toReviewResponse(await this.reviews.create(user.id, body), user.id);
	}

	@Get('reviews/:id')
	@OptionalAuth()
	@ApiOperation({ summary: 'Get a review' })
	@ApiOkResponse({ standardSchema: reviewResponseSchema, description: 'The review' })
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED',
		404: 'REVIEW_NOT_FOUND, also when it is held or removed and not yours',
	})
	async getReview(
		@CurrentUser() user: User | null,
		@Param('id', { schema: z.uuid() }) id: string,
	): Promise<ReviewResponse> {
		return toReviewResponse(await this.reviews.getVisible(id, user?.id), user?.id);
	}

	@Get('buildings/:id/reviews')
	@OptionalAuth()
	@ApiOperation({ summary: "List a building's published reviews" })
	// Swagger marks every `@Query()` as required, whatever its schema says.
	@ApiQuery({ name: 'cursor', required: false })
	@ApiQuery({ name: 'limit', required: false })
	@ApiOkResponse({ standardSchema: reviewPageSchema, description: 'Newest first' })
	@ApiErrorResponses({ 400: 'VALIDATION_FAILED', 404: 'BUILDING_NOT_FOUND' })
	async listBuildingReviews(
		@CurrentUser() user: User | null,
		@Param('id', { schema: z.uuid() }) id: string,
		@Query('cursor', { schema: cursorSchema }) cursor: string | undefined,
		@Query('limit', { schema: limitSchema }) limit: number,
	): Promise<ReviewPage> {
		const page = await this.reviews.listPublished(id, { cursor, limit });
		return {
			items: page.items.map((review) => toReviewResponse(review, user?.id)),
			nextCursor: page.nextCursor,
		};
	}
}
