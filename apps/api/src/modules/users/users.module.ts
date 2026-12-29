import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../auth/entities/user.entity.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { AuditLog } from './entities/audit-log.entity.js';
import { ExpertAvailability } from './entities/expert-availability.entity.js';
import { ExpertCredential } from './entities/expert-credential.entity.js';
import { ExpertProfile } from './entities/expert-profile.entity.js';
import { UserDevice } from './entities/user-device.entity.js';
import { AdminUsersController, UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [
    UploadsModule,
    ProvidersModule,
    TypeOrmModule.forFeature([
      User,
      UserDevice,
      ExpertProfile,
      ExpertCredential,
      ExpertAvailability,
      AuditLog,
    ]),
  ],
  controllers: [UsersController, AdminUsersController],
  providers: [UsersService],
})
export class UsersModule {}
