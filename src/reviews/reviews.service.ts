import { type Loaded, LockMode, UniqueConstraintViolationException, wrap } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { BuildingsService } from '../buildings/buildings.service.js';
import type { ErrorPayload } from '../errors/error-response.js';
import { findPersonalData } from './personal-data.js';
import {
	RATING_KEYS,
	type RatingKey,
	type ReviewEntity,
	ReviewRevisionSchema,
	ReviewSchema,
} from './review.entity.js';
import type { CreateReview, UpdateReview } from './review.schemas.js';

export type ReviewWithBuilding = Loaded<ReviewEntity, 'building'>;

function toColumns(input: UpdateReview) {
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

	async create(userId: string, input: CreateReview): Promise<ReviewWithBuilding> {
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
				return this.withBuilding(em, review);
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

	/**
	 * Saves the previous version only if it was public: a held one may hold the phone number the
	 * author has just removed (decisions/0013).
	 */
	async update(userId: string, id: string, input: UpdateReview): Promise<ReviewWithBuilding> {
		return this.em.transactional(async (em) => {
			const review = await em.findOne(
				ReviewSchema,
				{ id, user: userId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE },
			);
			if (!review) throw this.notFound();
			if (review.status === 'removed') {
				const payload: ErrorPayload = {
					message: 'A removed review can’t be edited',
					code: 'REVIEW_REMOVED',
				};
				throw new ConflictException(payload);
			}

			const columns = toColumns(input);
			const changed = (Object.keys(columns) as (keyof typeof columns)[]).some(
				(key) => JSON.stringify(review[key]) !== JSON.stringify(columns[key]),
			);
			if (!changed) return this.withBuilding(em, review);

			if (review.status === 'published') {
				em.create(ReviewRevisionSchema, { review, snapshot: wrap(review).toObject() });
			}
			em.assign(review, columns);
			await em.flush();
			return this.withBuilding(em, review);
		});
	}

	/** Its history goes with it (cascade); the building stays. */
	async delete(userId: string, id: string): Promise<void> {
		if ((await this.em.nativeDelete(ReviewSchema, { id, user: userId })) === 0) {
			throw this.notFound();
		}
	}

	async listMine(userId: string): Promise<ReviewWithBuilding[]> {
		return this.em.find(
			ReviewSchema,
			{ user: userId },
			{ orderBy: { createdAt: 'desc', id: 'desc' }, populate: ['building'] },
		);
	}

	/** 404, not 403, when it isn't public: doesn't reveal that it exists. */
	async getVisible(id: string, viewerId?: string): Promise<ReviewWithBuilding> {
		const review = await this.em.findOne(ReviewSchema, { id }, { populate: ['building'] });
		if (!review || (review.status !== 'published' && review.user.id !== viewerId)) {
			throw this.notFound();
		}
		return review;
	}

	async listPublished(
		buildingId: string,
		page: { limit: number; cursor?: string },
	): Promise<{ items: ReviewWithBuilding[]; nextCursor: string | null }> {
		await this.buildings.getById(buildingId);
		const result = await this.em.findByCursor(ReviewSchema, {
			where: { building: buildingId, status: 'published' },
			orderBy: { createdAt: 'desc', id: 'desc' },
			first: page.limit,
			after: page.cursor,
			includeCount: false,
			populate: ['building'],
		});
		return { items: result.items, nextCursor: result.hasNextPage ? result.endCursor : null };
	}

	/** Last, after the revision is saved: its snapshot must hold the building's id, not its data. */
	private async withBuilding(em: EntityManager, review: ReviewEntity): Promise<ReviewWithBuilding> {
		const [loaded] = await em.populate([review], ['building']);
		return loaded;
	}

	private notFound(): NotFoundException {
		const payload: ErrorPayload = { message: 'Review not found', code: 'REVIEW_NOT_FOUND' };
		return new NotFoundException(payload);
	}
}
