import { DocumentStorage } from './document-storage.js';
import { Provider } from './entities/providers.entity.js';
import { Application } from './entities/provider-applications.entity.js';
import { Document } from './entities/provider-documents.entity.js';
import { Specialty } from './entities/specialties.entity.js';
import { ReviewEvent } from './entities/provider-review-histories.entity.js';
import { ReviewNotice } from './entities/provider-notifications.entity.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProvidersController } from './providers.controller.js';
import { ProvidersService } from './providers.service.js';
import { ReviewService } from './review.service.js';
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Provider,
      Application,
      Document,
      Specialty,
      ReviewEvent,
      ReviewNotice,
    ]),
  ],
  controllers: [ProvidersController],
  providers: [ProvidersService, ReviewService, DocumentStorage],
  exports: [ReviewService],
})
export class ProvidersModule {}
