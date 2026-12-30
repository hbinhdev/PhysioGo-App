import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthRequest } from '../auth/auth.guard.js';
import {
  BookingReasonDto,
  CheckOutBookingDto,
  GpsCheckInDto,
  UpsertSessionNoteDto,
} from './dto/expert-booking.dto.js';
import { ExpertBookingsService } from './expert-bookings.service.js';

@Controller('expert-bookings')
export class ExpertBookingsController {
  constructor(private readonly bookingsService: ExpertBookingsService) {}

  @Get('me')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  getMyBookings(@Req() req: AuthRequest) {
    return this.bookingsService.getExpertBookings(
      req.principal.id,
      req.principal.role,
    );
  }

  @Post(':id/accept')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  acceptBooking(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.acceptBooking(
      req.principal.id,
      req.principal.role,
      id,
    );
  }

  @Post(':id/reject')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  rejectBooking(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: BookingReasonDto,
  ) {
    return this.bookingsService.rejectBooking(
      req.principal.id,
      req.principal.role,
      id,
      body,
    );
  }

  @Post(':id/cancel')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  cancelBooking(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: BookingReasonDto,
  ) {
    return this.bookingsService.cancelBooking(
      req.principal.id,
      req.principal.role,
      id,
      body,
    );
  }

  @Post(':id/depart')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  departBooking(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.departBooking(
      req.principal.id,
      req.principal.role,
      id,
    );
  }

  @Post(':id/check-in')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  checkInBooking(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: GpsCheckInDto,
  ) {
    return this.bookingsService.checkInBooking(
      req.principal.id,
      req.principal.role,
      id,
      body,
    );
  }

  @Post(':id/check-out')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  checkOutBooking(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CheckOutBookingDto,
  ) {
    return this.bookingsService.checkOutBooking(
      req.principal.id,
      req.principal.role,
      id,
      body,
    );
  }

  @Put(':id/session-note')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  upsertSessionNote(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpsertSessionNoteDto,
  ) {
    return this.bookingsService.upsertSessionNote(
      req.principal.id,
      req.principal.role,
      id,
      body,
    );
  }
}

