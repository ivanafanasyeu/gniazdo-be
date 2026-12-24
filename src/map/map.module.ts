import { Module } from '@nestjs/common';

import { ScoresModule } from '../scores/scores.module.js';
import { MapController } from './map.controller.js';
import { MapService } from './map.service.js';

@Module({
	imports: [ScoresModule],
	controllers: [MapController],
	providers: [MapService],
})
export class MapModule {}
