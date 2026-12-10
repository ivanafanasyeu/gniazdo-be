import type { Loaded } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';

import type { ErrorPayload } from '../errors/error-response.js';
import { type BuildingEntity, BuildingSchema } from './building.entity.js';

export type BuildingWithDeveloper = Loaded<BuildingEntity, 'developer'>;

@Injectable()
export class BuildingsService {
	constructor(private readonly em: EntityManager) {}

	async getById(id: string): Promise<BuildingWithDeveloper> {
		const building = await this.em.findOne(BuildingSchema, { id }, { populate: ['developer'] });
		if (!building) {
			const payload: ErrorPayload = { message: 'Building not found', code: 'BUILDING_NOT_FOUND' };
			throw new NotFoundException(payload);
		}
		return building;
	}
}
