import { Body, Controller, Get, HttpCode, Patch, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthRequest } from '../auth/auth.guard.js';
import { CompleteProfileDto } from './dto/complete-profile.dto.js';
import { RegisterDeviceDto } from './dto/register-device.dto.js';
import { UsersService } from './users.service.js';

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
}
