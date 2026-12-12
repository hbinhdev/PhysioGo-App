import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { HealthCheckResponse } from '@app/shared';

@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async check(): Promise<HealthCheckResponse> {
    let dbUp = false;
    try {
      await this.dataSource.query('SELECT 1');
      dbUp = true;
    } catch {
      dbUp = false;
    }

    return {
      status: dbUp ? 'ok' : 'error',
      database: dbUp ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
  }
}

