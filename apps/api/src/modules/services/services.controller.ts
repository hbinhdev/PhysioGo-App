import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthRequest } from '../auth/auth.guard.js';
import {
  CreateServicePackageDto,
  UpdateServicePackageDto,
} from './dto/service-package.dto.js';
import { ServicesService } from './services.service.js';

@Controller('expert-services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get('me')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  getMyCatalog(@Req() req: AuthRequest) {
    return this.servicesService.getMyCatalog(
      req.principal.id,
      req.principal.role,
    );
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  createPackage(
    @Req() req: AuthRequest,
    @Body() body: CreateServicePackageDto,
  ) {
    return this.servicesService.createPackage(
      req.principal.id,
      req.principal.role,
      body,
    );
  }

  @Patch(':id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  updatePackage(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateServicePackageDto,
  ) {
    return this.servicesService.updatePackage(
      req.principal.id,
      req.principal.role,
      id,
      body,
    );
  }

  @Delete(':id')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  deletePackage(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicesService.deletePackage(
      req.principal.id,
      req.principal.role,
      id,
    );
  }
}

