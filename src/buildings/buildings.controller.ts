import { Controller, Get, Param } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

import { Public } from '../auth/public.decorator.js';
import { ApiErrorResponses } from '../errors/api-error-responses.js';
import {
	type BuildingResponse,
	buildingResponseSchema,
	toBuildingResponse,
} from './building.schemas.js';
import { BuildingsService } from './buildings.service.js';

@ApiTags('buildings')
@Controller('buildings')
export class BuildingsController {
	constructor(private readonly buildings: BuildingsService) {}

	@Get(':id')
	@Public()
	@ApiOperation({ summary: 'Get a building' })
	@ApiOkResponse({ standardSchema: buildingResponseSchema, description: 'The building' })
	@ApiErrorResponses({ 400: 'VALIDATION_FAILED', 404: 'BUILDING_NOT_FOUND' })
	async getBuilding(@Param('id', { schema: z.uuid() }) id: string): Promise<BuildingResponse> {
		return toBuildingResponse(await this.buildings.getById(id));
	}
}
