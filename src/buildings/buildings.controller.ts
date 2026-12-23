import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';

import { Public } from '../auth/public.decorator.js';
import { ApiErrorResponses } from '../errors/api-error-responses.js';
import { RATE_LIMITS } from '../rate-limit/limits.js';
import { ScoresService } from '../scores/scores.service.js';
import {
	type BuildingLookup,
	buildingLookupSchema,
	type BuildingResponse,
	buildingResponseSchema,
	externalIdSchema,
	toBuildingResponse,
} from './building.schemas.js';
import { BuildingsService } from './buildings.service.js';

@ApiTags('buildings')
@Controller('buildings')
export class BuildingsController {
	constructor(
		private readonly buildings: BuildingsService,
		private readonly scores: ScoresService,
	) {}

	// Declared before `:id`: Express matches routes in order.
	@Throttle(RATE_LIMITS.geocoder)
	@Get('lookup')
	@Public()
	@ApiOperation({ summary: 'Get the address of a search suggestion' })
	@ApiOkResponse({ standardSchema: buildingLookupSchema, description: 'The address' })
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED, BUILDING_NOT_RECOGNISED or COUNTRY_NOT_SUPPORTED',
		503: 'The address lookup is unavailable; try again later',
	})
	async lookupBuilding(
		@Query('source', { schema: z.literal('osm') }) _source: 'osm',
		@Query('externalId', { schema: externalIdSchema }) externalId: string,
		@Query('lat', { schema: z.coerce.number().min(-90).max(90) }) lat: number,
		@Query('lng', { schema: z.coerce.number().min(-180).max(180) }) lng: number,
	): Promise<BuildingLookup> {
		return this.buildings.lookup({ externalId, location: { lat, lng } });
	}

	@Get(':id')
	@Public()
	@ApiOperation({ summary: 'Get a building with its scores' })
	@ApiOkResponse({ standardSchema: buildingResponseSchema, description: 'The building' })
	@ApiErrorResponses({ 400: 'VALIDATION_FAILED', 404: 'BUILDING_NOT_FOUND' })
	async getBuilding(@Param('id', { schema: z.uuid() }) id: string): Promise<BuildingResponse> {
		const building = await this.buildings.getById(id);
		return toBuildingResponse(building, await this.scores.forBuilding(id));
	}
}
