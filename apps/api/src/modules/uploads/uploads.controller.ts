import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthRequest } from '../auth/auth.guard.js';
import { PresignedUrlDto } from './dto/presigned-url.dto.js';
import { UploadsService } from './uploads.service.js';

@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('presigned-url')
  @HttpCode(200)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  createPresignedUrl(
    @Req() req: AuthRequest,
    @Body() body: PresignedUrlDto,
  ) {
    return this.uploadsService.createPresignedUrl(req.principal.id, body);
  }
}

