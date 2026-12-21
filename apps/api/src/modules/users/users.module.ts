import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../auth/entities/user.entity.js';
import { AuditLog } from './entities/audit-log.entity.js';
import { ExpertCredential } from './entities/expert-credential.entity.js';
import { ExpertProfile } from './entities/expert-profile.entity.js';
import { UserDevice } from './entities/user-device.entity.js';
import { AdminUsersController, UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserDevice,
      ExpertProfile,
      ExpertCredential,
      AuditLog,
    ]),
  ],
  controllers: [UsersController, AdminUsersController],
  providers: [UsersService],
})
export class UsersModule {}
