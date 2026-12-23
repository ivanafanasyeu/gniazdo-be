import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { Public } from '../auth/public.decorator.js';
import { ApiErrorResponses } from '../errors/api-error-responses.js';
import type { SupportedCountry } from '../geocoding/supported-countries.js';
import { RATE_LIMITS } from '../rate-limit/limits.js';
import {
	searchCountrySchema,
	searchQuerySchema,
	type SearchResponse,
	searchResponseSchema,
} from './search.schemas.js';
import { SearchService } from './search.service.js';

@ApiTags('search')
@Controller('search')
export class SearchController {
	constructor(private readonly searchService: SearchService) {}

	@Throttle(RATE_LIMITS.geocoder)
	@Get()
	@Public()
	@ApiOperation({ summary: 'Suggest buildings for an address, while it is typed' })
	// Swagger marks every `@Query()` as required, whatever its schema says.
	@ApiQuery({ name: 'country', required: false })
	@ApiOkResponse({ standardSchema: searchResponseSchema, description: 'Up to 10, best first' })
	@ApiErrorResponses({
		400: 'VALIDATION_FAILED',
		503: 'The address lookup is unavailable and gniazdo has no match; try again later',
	})
	async search(
		@Query('q', { schema: searchQuerySchema }) query: string,
		@Query('country', { schema: searchCountrySchema }) country: SupportedCountry,
	): Promise<SearchResponse> {
		return this.searchService.search(query, country);
	}
}
