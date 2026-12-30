import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../auth/entities/user.entity.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { BookingScreeningEntity } from './entities/booking-screening.entity.js';
import { ExpertBookingEntity } from './entities/expert-booking.entity.js';
import { ExpertBookingsController } from './expert-bookings.controller.js';
import { ExpertBookingsService } from './expert-bookings.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ExpertBookingEntity,
      BookingScreeningEntity,
      User,
    ]),
    WalletModule,
  ],
  controllers: [ExpertBookingsController],
  providers: [ExpertBookingsService],
  exports: [ExpertBookingsService],
})
export class ExpertBookingsModule {}

