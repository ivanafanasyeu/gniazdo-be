import { Module } from '@nestjs/common';

import { BuildingsModule } from '../buildings/buildings.module.js';
import { ReviewsController } from './reviews.controller.js';
import { ReviewsService } from './reviews.service.js';

@Module({
	imports: [BuildingsModule],
	controllers: [ReviewsController],
	providers: [ReviewsService],
})
export class ReviewsModule {}
