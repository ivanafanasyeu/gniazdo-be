import { Module } from '@nestjs/common';

import { BuildingsModule } from '../buildings/buildings.module.js';
import { GeocodingModule } from '../geocoding/geocoding.module.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

@Module({
	imports: [BuildingsModule, GeocodingModule],
	controllers: [SearchController],
	providers: [SearchService],
})
export class SearchModule {}
