import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles, type AuthRequest } from '../auth/auth.guard.js';
import { Role } from '../auth/entities/user.entity.js';
import {
  AuditQuery,
  CreateAdminDto,
  PageDto,
  ReasonDto,
  SuspendDto,
  UsersQuery,
} from './dto/admin.dto.js';
import { UpdateAvailabilityDto } from './dto/availability.dto.js';
import { CompleteProfileDto } from './dto/complete-profile.dto.js';
import { RegisterDeviceDto } from './dto/register-device.dto.js';
import { UsersService } from './users.service.js';

const actor = (req: AuthRequest) => ({
  id: req.principal.id,
  sessionId: req.sessionId ?? '',
});

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('profile')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  getProfile(@Req() req: AuthRequest) {
    return this.usersService.getProfile(req.principal.id);
  }

  @Patch('profile')
  @HttpCode(200)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  completeProfile(
    @Req() req: AuthRequest,
    @Body() body: CompleteProfileDto,
  ) {
    return this.usersService.completeProfile(
      req.principal.id,
      req.principal.role,
      body,
    );
  }

  @Post('devices')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  registerDevice(
    @Req() req: AuthRequest,
    @Body() body: RegisterDeviceDto,
  ) {
    return this.usersService.registerDevice(req.principal.id, body);
  }

  @Get('availability')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  getAvailability(@Req() req: AuthRequest) {
    return this.usersService.getAvailability(
      req.principal.id,
      req.principal.role,
    );
  }

  @Put('availability')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  updateAvailability(
    @Req() req: AuthRequest,
    @Body() body: UpdateAvailabilityDto,
  ) {
    return this.usersService.updateAvailability(
      req.principal.id,
      req.principal.role,
      body,
    );
  }
}

@Roles(Role.Admin)
@Controller('admin')
export class AdminUsersController {
  constructor(private readonly users: UsersService) {}

  @Get('users')
  list(@Query() q: UsersQuery) {
    return this.users.list(q);
  }

  @Get('admins')
  admins(@Query() q: UsersQuery) {
    return this.users.list(q, Role.Admin);
  }

  @Get('users/:id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.detail(id);
  }

  @Get('users/:id/sessions')
  sessions(@Param('id', ParseUUIDPipe) id: string, @Query() q: PageDto) {
    return this.users.sessions(id, q);
  }

  @Get('users/:id/activity')
  async activity(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageDto,
  ) {
    await this.users.detail(id);
    return this.users.logs({
      page: q.page,
      limit: q.limit,
      sortOrder: q.sortOrder,
      targetId: id,
    });
  }

  @Get('audit-logs')
  logs(@Query() q: AuditQuery) {
    return this.users.logs(q);
  }

  @Get('audit-logs/:id')
  log(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.log(id);
  }

  @Post('admins')
  create(@Req() req: AuthRequest, @Body() dto: CreateAdminDto) {
    return this.users.create(actor(req), dto);
  }

  @Post('users/:id/suspend')
  @HttpCode(200)
  suspend(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendDto,
  ) {
    return this.users.mutate(
      actor(req),
      id,
      'suspend',
      dto.reason,
      dto.suspendedUntil,
    );
  }

  @Post('users/:id/ban')
  @HttpCode(200)
  ban(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
  ) {
    return this.users.mutate(actor(req), id, 'ban', dto.reason);
  }

  @Post('users/:id/reactivate')
  @HttpCode(200)
  reactivate(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
  ) {
    return this.users.mutate(actor(req), id, 'reactivate', dto.reason);
  }

  @Post('users/:id/revoke-sessions')
  @HttpCode(200)
  revoke(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
  ) {
    return this.users.mutate(actor(req), id, 'revoke-sessions', dto.reason);
  }
}
