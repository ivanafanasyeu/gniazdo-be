import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import {
	ApiCreatedResponse,
	ApiNoContentResponse,
	ApiOkResponse,
	ApiOperation,
	ApiQuery,
	ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';

import { OptionalAuth } from '../auth/optional-auth.decorator.js';
import { ApiErrorResponses } from '../errors/api-error-responses.js';
import { RATE_LIMITS } from '../rate-limit/limits.js';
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
	type UpdateReview,
	updateReviewSchema,
} from './review.schemas.js';
import { ReviewsService } from './reviews.service.js';

@ApiTags('reviews')
@Controller()
export class ReviewsController {
	constructor(private readonly reviews: ReviewsService) {}

	@Throttle(RATE_LIMITS.postReview)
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

	@Put('reviews/:id')
	@Authenticate({ verifiedEmail: true })
	@ApiOperation({ summary: 'Edit your review' })
	@ApiOkResponse({
		standardSchema: reviewResponseSchema,
		description: 'Held again if the description has an email or phone number, published if not',
	})
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED',
		401: 'Not signed in',
		403: 'email_unverified',
		404: 'REVIEW_NOT_FOUND, also when it is not yours',
		409: 'REVIEW_REMOVED: removed by moderation',
	})
	async updateReview(
		@CurrentUser() user: User,
		@Param('id', { schema: z.uuid() }) id: string,
		@Body({ schema: updateReviewSchema }) body: UpdateReview,
	): Promise<ReviewResponse> {
		return toReviewResponse(await this.reviews.update(user.id, id, body), user.id);
	}

	@Delete('reviews/:id')
	@HttpCode(204)
	@ApiOperation({ summary: 'Delete your review, immediately and with its history' })
	@ApiNoContentResponse({ description: 'Deleted; the building stays' })
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED',
		401: 'Not signed in',
		404: 'REVIEW_NOT_FOUND, also when it is not yours',
	})
	async deleteReview(
		@CurrentUser() user: User,
		@Param('id', { schema: z.uuid() }) id: string,
	): Promise<void> {
		await this.reviews.delete(user.id, id);
	}

	@Get('me/reviews')
	@ApiOperation({ summary: 'List your reviews, held and removed ones included' })
	@ApiOkResponse({
		standardSchema: z.array(reviewResponseSchema),
		description: 'Newest first. One review per building, so no paging.',
	})
	@ApiErrorResponses({ 401: 'Not signed in' })
	async listMyReviews(@CurrentUser() user: User): Promise<ReviewResponse[]> {
		const reviews = await this.reviews.listMine(user.id);
		return reviews.map((review) => toReviewResponse(review, user.id));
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
