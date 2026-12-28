import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Roles, type AuthRequest } from '../auth/auth.guard.js';
import { Role } from '../auth/entities/user.entity.js';
import { BookingsService } from './bookings.service.js';
import {
  ShiftDto,
  DayQuery,
  CreateDto,
  MoveDto,
  CancelDto,
  EventDto,
} from './dto/booking.dto.js';
@Controller('admin')
@Roles(Role.Admin)
export class BookingsController {
  constructor(private service: BookingsService) {}
  @Post('booking-shifts') shift(@Req() r: AuthRequest, @Body() d: ShiftDto) {
    return this.service.shift(r.principal.id, d);
  }
  @Patch('booking-shifts/:id/close') close(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.close(id, r.principal.id);
  }
  @Get('booking-shifts') list(@Query() q: DayQuery) {
    return this.service.day(q, 'shifts');
  }
  @Get('availability') slots(@Query() q: DayQuery) {
    return this.service.day(q, 'slots');
  }
  @Get('bookings') day(@Query() q: DayQuery) {
    return this.service.day(q, 'bookings');
  }
  @Get('bookings/:id') detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(id);
  }
  @Post('bookings') create(@Req() r: AuthRequest, @Body() d: CreateDto) {
    return this.service.create(r.principal.id, d);
  }
  @Patch('bookings/:id/reschedule') move(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: MoveDto,
  ) {
    return this.service.change(r.principal.id, id, d);
  }
  @Patch('bookings/:id/cancel') cancel(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: CancelDto,
  ) {
    return this.service.change(r.principal.id, id, d);
  }
  @Post('bookings/:id/events') event(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: EventDto,
  ) {
    return this.service.change(r.principal.id, id, d);
  }
}
