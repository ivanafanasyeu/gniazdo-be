import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Public } from '../auth/public.decorator.js';
import { ApiErrorResponses } from '../errors/api-error-responses.js';
import { validationException } from '../errors/validation.pipe.js';
import {
	bboxSchema,
	checkBboxSize,
	type MapBuildings,
	mapBuildingsSchema,
	type MapQuery,
	zoomSchema,
} from './map.schemas.js';
import { MapService } from './map.service.js';

@ApiTags('map')
@Controller('map')
export class MapController {
	constructor(private readonly map: MapService) {}

	@Get('buildings')
	@Public()
	@ApiOperation({ summary: 'Reviewed buildings in a map area, grouped where there are many' })
	@ApiOkResponse({
		standardSchema: mapBuildingsSchema,
		description: 'Up to 200 buildings; above that, groups on a grid with single buildings kept',
	})
	@ApiErrorResponses({ 400: 'VALIDATION_FAILED' })
	async buildings(
		@Query('bbox', { schema: bboxSchema }) bbox: MapQuery['bbox'],
		@Query('zoom', { schema: zoomSchema }) zoom: number,
	): Promise<MapBuildings> {
		if (!checkBboxSize({ bbox, zoom })) {
			throw validationException([{ path: ['bbox'], message: 'Too large for the zoom' }]);
		}
		return this.map.buildings({ bbox, zoom });
	}
}
