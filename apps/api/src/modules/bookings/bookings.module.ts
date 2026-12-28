import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking, Shift, BookingEvent } from './entities/booking.entity.js';
import { BookingsService } from './bookings.service.js';
import { BookingsController } from './bookings.controller.js';
@Module({
  imports: [TypeOrmModule.forFeature([Booking, Shift, BookingEvent])],
  providers: [BookingsService],
  controllers: [BookingsController],
})
export class BookingsModule {}
