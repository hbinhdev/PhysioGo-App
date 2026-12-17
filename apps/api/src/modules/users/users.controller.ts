import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  HttpCode,
} from '@nestjs/common';
import { Roles, type AuthRequest } from '../auth/auth.guard.js';
import { Role } from '../auth/entities/user.entity.js';
import { UsersService } from './users.service.js';
import {
  UsersQuery,
  PageDto,
  AuditQuery,
  CreateAdminDto,
  ReasonDto,
  SuspendDto,
} from './dto/admin.dto.js';
const actor = (req: AuthRequest) => ({
  id: req.principal.id,
  sessionId: req.sessionId,
});
@Roles(Role.Admin)
@Controller('admin')
export class UsersController {
  constructor(private users: UsersService) {}
  @Get('users') list(@Query() q: UsersQuery) {
    return this.users.list(q);
  }
  @Get('admins') admins(@Query() q: UsersQuery) {
    return this.users.list(q, Role.Admin);
  }
  @Get('users/:id') detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.detail(id);
  }
  @Get('users/:id/sessions') sessions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageDto,
  ) {
    return this.users.sessions(id, q);
  }
  @Get('users/:id/activity') async activity(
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
  @Get('audit-logs') logs(@Query() q: AuditQuery) {
    return this.users.logs(q);
  }
  @Get('audit-logs/:id') log(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.log(id);
  }
  @Post('admins') create(@Req() req: AuthRequest, @Body() dto: CreateAdminDto) {
    return this.users.create(actor(req), dto);
  }
  @Post('users/:id/suspend') @HttpCode(200) suspend(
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
  @Post('users/:id/ban') @HttpCode(200) ban(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
  ) {
    return this.users.mutate(actor(req), id, 'ban', dto.reason);
  }
  @Post('users/:id/reactivate') @HttpCode(200) reactivate(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
  ) {
    return this.users.mutate(actor(req), id, 'reactivate', dto.reason);
  }
  @Post('users/:id/revoke-sessions') @HttpCode(200) revoke(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
  ) {
    return this.users.mutate(actor(req), id, 'revoke-sessions', dto.reason);
  }
}
