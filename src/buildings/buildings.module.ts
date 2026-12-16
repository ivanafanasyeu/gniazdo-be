import { Module } from '@nestjs/common';

import { GeocodingModule } from '../geocoding/geocoding.module.js';
import { ScoresModule } from '../scores/scores.module.js';
import { BuildingsController } from './buildings.controller.js';
import { BuildingsService } from './buildings.service.js';

@Module({
	imports: [GeocodingModule, ScoresModule],
	controllers: [BuildingsController],
	providers: [BuildingsService],
	exports: [BuildingsService],
})
export class BuildingsModule {}
