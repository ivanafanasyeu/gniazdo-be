import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { BuildingsService } from '../buildings/buildings.service.js';
import type { ErrorPayload } from '../errors/error-response.js';
import { findPersonalData } from './personal-data.js';
import { RATING_KEYS, type RatingKey, type ReviewEntity, ReviewSchema } from './review.entity.js';
import type { CreateReview } from './review.schemas.js';

function toColumns(input: Omit<CreateReview, 'building'>) {
	const description = input.description || null;
	return {
		residentType: input.residentType,
		livedFrom: `${input.livedFrom}-01`,
		livedTo: input.livedTo ? `${input.livedTo}-01` : null,
		floor: input.floor,
		position: input.position ?? [],
		description,
		status: findPersonalData(description).length > 0 ? ('held' as const) : ('published' as const),
		...(Object.fromEntries(RATING_KEYS.map((key) => [key, input.ratings[key] ?? null])) as Record<
			RatingKey,
			number | null
		>),
	};
}

@Injectable()
export class ReviewsService {
	constructor(
		private readonly em: EntityManager,
		private readonly buildings: BuildingsService,
	) {}

	async create(userId: string, input: CreateReview): Promise<ReviewEntity> {
		// Before the transaction: it may call the geocoder, and must not hold a connection meanwhile.
		const building = await this.buildings.resolve(input.building);
		try {
			return await this.em.transactional(async (em) => {
				const buildingId = await this.buildings.ensureExists(em, building);
				const review = em.create(ReviewSchema, {
					user: userId,
					building: buildingId,
					...toColumns(input),
				});
				await em.flush();
				return review;
			});
		} catch (error) {
			if (error instanceof UniqueConstraintViolationException) {
				const payload: ErrorPayload = {
					message: 'You have already reviewed this building',
					code: 'REVIEW_EXISTS',
				};
				throw new ConflictException(payload);
			}
			throw error;
		}
	}

	/** 404, not 403, when it isn't public: doesn't reveal that it exists. */
	async getVisible(id: string, viewerId?: string): Promise<ReviewEntity> {
		const review = await this.em.findOne(ReviewSchema, { id });
		if (!review || (review.status !== 'published' && review.user.id !== viewerId)) {
			const payload: ErrorPayload = { message: 'Review not found', code: 'REVIEW_NOT_FOUND' };
			throw new NotFoundException(payload);
		}
		return review;
	}

	async listPublished(
		buildingId: string,
		page: { limit: number; cursor?: string },
	): Promise<{ items: ReviewEntity[]; nextCursor: string | null }> {
		await this.buildings.getById(buildingId);
		const result = await this.em.findByCursor(ReviewSchema, {
			where: { building: buildingId, status: 'published' },
			orderBy: { createdAt: 'desc', id: 'desc' },
			first: page.limit,
			after: page.cursor,
			includeCount: false,
		});
		return { items: result.items, nextCursor: result.hasNextPage ? result.endCursor : null };
	}
}
