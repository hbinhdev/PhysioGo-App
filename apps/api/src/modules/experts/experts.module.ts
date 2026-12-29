import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../auth/entities/user.entity.js';
import { ExpertServicePackageEntity } from '../services/entities/expert-service-package.entity.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { ExpertAvailability } from '../users/entities/expert-availability.entity.js';
import { Document } from '../providers/entities/provider-documents.entity.js';
import { ExpertProfile } from '../users/entities/expert-profile.entity.js';
import {
  AVAILABILITY_SLOT_PROVIDER,
  ScheduleOnlySlotProvider,
} from './availability-slot.provider.js';
import { ExpertsController } from './experts.controller.js';
import { ExpertsService } from './experts.service.js';
import { PlacesService } from './places.service.js';

@Module({
  imports: [
    UploadsModule,
    TypeOrmModule.forFeature([
      User,
      ExpertProfile,
      Document,
      ExpertAvailability,
      ExpertServicePackageEntity,
    ]),
  ],
  controllers: [ExpertsController],
  providers: [
    ExpertsService,
    PlacesService,
    ScheduleOnlySlotProvider,
    {
      provide: AVAILABILITY_SLOT_PROVIDER,
      useExisting: ScheduleOnlySlotProvider,
    },
  ],
  exports: [ExpertsService, PlacesService],
})
export class ExpertsModule {}
