import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from './entities/audit-log.entity.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
@Module({
  imports: [TypeOrmModule.forFeature([AuditLog])],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
