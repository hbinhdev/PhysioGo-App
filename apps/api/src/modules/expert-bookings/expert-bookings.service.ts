import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { ExpertBookingItem } from '@app/shared';
import { Role, User } from '../auth/entities/user.entity.js';
import { WalletService } from '../wallet/wallet.service.js';
import {
  BookingReasonDto,
  CheckOutBookingDto,
  GpsCheckInDto,
} from './dto/expert-booking.dto.js';
import { BookingScreeningEntity } from './entities/booking-screening.entity.js';
import { ExpertBookingEntity } from './entities/expert-booking.entity.js';

const EARTH_RADIUS_METERS = 6_371_000;
const PLATFORM_FEE_RATE = 0.15;

const STATUS_PRIORITY: Record<string, number> = {
  PENDING_ACCEPTANCE: 0,
  CHECKED_IN: 1,
  ON_THE_WAY: 2,
  CONFIRMED: 3,
  COMPLETED: 4,
  REJECTED: 5,
  CANCELLED: 6,
};

function computeFeeBreakdown(
  totalPriceVnd: number,
  storedFee = 0,
  storedEarning = 0,
): { platformFeeVnd: number; expertEarningVnd: number } {
  const platformFeeVnd =
    storedFee > 0 ? storedFee : Math.round(totalPriceVnd * PLATFORM_FEE_RATE);
  const expertEarningVnd =
    storedEarning > 0
      ? storedEarning
      : Math.max(0, totalPriceVnd - platformFeeVnd);
  return { platformFeeVnd, expertEarningVnd };
}

export function calculateHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(
    EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)),
  );
}

@Injectable()
export class ExpertBookingsService {
  constructor(
    @InjectRepository(ExpertBookingEntity)
    private readonly bookingRepo: Repository<ExpertBookingEntity>,
    @InjectRepository(BookingScreeningEntity)
    private readonly screeningRepo: Repository<BookingScreeningEntity>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly walletService: WalletService,
  ) {}

  private assertExpertRole(role: Role): void {
    if (role !== Role.Expert && role !== Role.Provider) {
      throw new ForbiddenException(
        'Chỉ tài khoản Chuyên gia mới có thể quản lý ca làm việc.',
      );
    }
  }

  private async hydrateItems(
    bookings: ExpertBookingEntity[],
  ): Promise<ExpertBookingItem[]> {
    if (bookings.length === 0) return [];

    const bookingIds = bookings.map((b) => b.id);
    const clientIds = [...new Set(bookings.map((b) => b.clientId))];

    const [screenings, clients] = await Promise.all([
      this.screeningRepo.find({ where: { bookingId: In(bookingIds) } }),
      this.userRepo.find({ where: { id: In(clientIds) } }),
    ]);

    const screeningByBooking = new Map(
      screenings.map((s) => [s.bookingId, s]),
    );
    const clientById = new Map(clients.map((c) => [c.id, c]));

    return bookings.map((b) => {
      const screening = screeningByBooking.get(b.id);
      const client = clientById.get(b.clientId);
      const fees = computeFeeBreakdown(
        b.totalPriceVnd,
        b.platformFeeVnd,
        b.expertEarningVnd,
      );
      return {
        id: b.id,
        clientId: b.clientId,
        clientName:
          client?.fullName?.trim() ||
          client?.email?.split('@')[0] ||
          'Khách hàng',
        clientPhone: client?.phone ?? null,
        expertId: b.expertId,
        servicePackageId: b.servicePackageId,
        serviceName: b.serviceName,
        durationMinutes: b.durationMinutes,
        serviceMode: b.serviceMode,
        status: b.status,
        scheduledStart: b.scheduledStart.toISOString(),
        scheduledEnd: b.scheduledEnd.toISOString(),
        addressText: b.addressText,
        targetLat: b.targetLat,
        targetLng: b.targetLng,
        totalPriceVnd: b.totalPriceVnd,
        paymentMethod: b.paymentMethod ?? 'ONLINE',
        platformFeeVnd: fees.platformFeeVnd,
        expertEarningVnd: fees.expertEarningVnd,
        rejectionReason: b.rejectionReason ?? null,
        postSessionNotes: b.postSessionNotes ?? null,
        departedAt: b.departedAt?.toISOString() ?? null,
        checkedInAt: b.checkedInAt?.toISOString() ?? null,
        checkedInLat: b.checkedInLat,
        checkedInLng: b.checkedInLng,
        checkedInDistanceMeters: b.checkedInDistanceMeters,
        checkInPhotoUrl: b.checkInPhotoUrl,
        checkedOutAt: b.checkedOutAt?.toISOString() ?? null,
        screening: screening
          ? {
              painAreas: screening.painAreas ?? [],
              painLevel: screening.painLevel,
              medicalAlerts: screening.medicalAlerts ?? [],
              notes: screening.notes,
            }
          : null,
      };
    });
  }

  private async getOwnedExpertBooking(
    expertId: string,
    role: Role,
    bookingId: string,
  ): Promise<ExpertBookingEntity> {
    this.assertExpertRole(role);
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
    });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy ca làm việc.');
    }
    if (booking.expertId !== expertId) {
      throw new ForbiddenException('Bạn không có quyền thao tác trên ca này.');
    }
    return booking;
  }

  private async saveAndHydrate(
    booking: ExpertBookingEntity,
  ): Promise<ExpertBookingItem> {
    const saved = await this.bookingRepo.save(booking);
    const [item] = await this.hydrateItems([saved]);
    return item;
  }

  private parseReason(raw: string, errorMessage: string): string {
    const reason = raw.trim();
    if (reason.length < 3) {
      throw new BadRequestException(errorMessage);
    }
    return reason;
  }

  async getExpertBookings(
    expertId: string,
    role: Role,
  ): Promise<ExpertBookingItem[]> {
    this.assertExpertRole(role);
    const bookings = await this.bookingRepo.find({
      where: { expertId },
      order: { createdAt: 'DESC' },
    });

    bookings.sort((a, b) => {
      const pa = STATUS_PRIORITY[a.status] ?? 9;
      const pb = STATUS_PRIORITY[b.status] ?? 9;
      if (pa !== pb) return pa - pb;
      if (a.status === 'PENDING_ACCEPTANCE') {
        return b.createdAt.getTime() - a.createdAt.getTime();
      }
      return a.scheduledStart.getTime() - b.scheduledStart.getTime();
    });

    return this.hydrateItems(bookings);
  }

  async acceptBooking(
    expertId: string,
    role: Role,
    bookingId: string,
  ): Promise<ExpertBookingItem> {
    const booking = await this.getOwnedExpertBooking(expertId, role, bookingId);
    if (booking.status !== 'PENDING_ACCEPTANCE') {
      throw new BadRequestException(
        'Chỉ có thể nhận ca đang ở trạng thái chờ xác nhận.',
      );
    }

    booking.status = 'CONFIRMED';
    return this.saveAndHydrate(booking);
  }

  async rejectBooking(
    expertId: string,
    role: Role,
    bookingId: string,
    dto: BookingReasonDto,
  ): Promise<ExpertBookingItem> {
    const booking = await this.getOwnedExpertBooking(expertId, role, bookingId);
    if (booking.status !== 'PENDING_ACCEPTANCE') {
      throw new BadRequestException(
        'Chỉ có thể từ chối ca đang ở trạng thái chờ xác nhận.',
      );
    }

    booking.status = 'REJECTED';
    booking.rejectionReason = this.parseReason(
      dto.reason,
      'Vui lòng nhập lý do từ chối.',
    );
    return this.saveAndHydrate(booking);
  }

  async cancelBooking(
    expertId: string,
    role: Role,
    bookingId: string,
    dto: BookingReasonDto,
  ): Promise<ExpertBookingItem> {
    const booking = await this.getOwnedExpertBooking(expertId, role, bookingId);
    if (
      booking.status !== 'CONFIRMED' &&
      booking.status !== 'PENDING_ACCEPTANCE'
    ) {
      throw new BadRequestException(
        'Chỉ có thể hủy ca trước khi bắt đầu di chuyển hoặc check-in.',
      );
    }

    booking.status = 'CANCELLED';
    booking.rejectionReason = this.parseReason(
      dto.reason,
      'Vui lòng nhập lý do hủy ca.',
    );
    return this.saveAndHydrate(booking);
  }

  async departBooking(
    expertId: string,
    role: Role,
    bookingId: string,
  ): Promise<ExpertBookingItem> {
    const booking = await this.getOwnedExpertBooking(expertId, role, bookingId);
    if (booking.status !== 'CONFIRMED') {
      throw new BadRequestException(
        'Chỉ có thể chuyển trạng thái Đang đi từ ca đã xác nhận.',
      );
    }

    booking.status = 'ON_THE_WAY';
    booking.departedAt = new Date();
    return this.saveAndHydrate(booking);
  }

  async checkInBooking(
    expertId: string,
    role: Role,
    bookingId: string,
    dto: GpsCheckInDto,
  ): Promise<ExpertBookingItem> {
    const booking = await this.getOwnedExpertBooking(expertId, role, bookingId);

    const canCheckIn =
      booking.status === 'ON_THE_WAY' ||
      (booking.serviceMode === 'CLINIC' && booking.status === 'CONFIRMED');
    if (!canCheckIn) {
      throw new BadRequestException(
        booking.serviceMode === 'HOME'
          ? 'Vui lòng bấm "Bắt đầu đi" trước khi xác nhận đã đến.'
          : 'Trạng thái ca hiện tại không thể xác nhận đã đến.',
      );
    }

    const photoUrl = dto.checkInPhotoUrl?.trim();
    if (!photoUrl) {
      throw new BadRequestException(
        'Vui lòng tải lên hình ảnh check-in để xác nhận đã đến.',
      );
    }

    let distanceMeters: number | null = null;
    if (
      dto.lat != null &&
      dto.lng != null &&
      booking.targetLat != null &&
      booking.targetLng != null
    ) {
      distanceMeters = calculateHaversineMeters(
        dto.lat,
        dto.lng,
        booking.targetLat,
        booking.targetLng,
      );
    }

    booking.status = 'CHECKED_IN';
    booking.checkedInAt = new Date();
    booking.checkedInLat = dto.lat ?? null;
    booking.checkedInLng = dto.lng ?? null;
    booking.checkedInDistanceMeters = distanceMeters;
    booking.checkInPhotoUrl = photoUrl;

    return this.saveAndHydrate(booking);
  }

  async checkOutBooking(
    expertId: string,
    role: Role,
    bookingId: string,
    dto?: CheckOutBookingDto,
  ): Promise<ExpertBookingItem> {
    const booking = await this.getOwnedExpertBooking(expertId, role, bookingId);

    if (booking.status !== 'CHECKED_IN') {
      throw new BadRequestException(
        'Vui lòng xác nhận đã đến trước khi kết thúc ca (Check-out).',
      );
    }

    const { platformFeeVnd, expertEarningVnd } = computeFeeBreakdown(
      booking.totalPriceVnd,
      booking.platformFeeVnd,
      0,
    );

    if (booking.paymentMethod === 'CASH') {
      await this.walletService.deductPlatformFee(
        expertId,
        booking.id,
        platformFeeVnd,
        booking.serviceName,
      );
    } else {
      await this.walletService.creditBookingEarning(
        expertId,
        booking.id,
        expertEarningVnd,
        booking.serviceName,
      );
    }

    booking.platformFeeVnd = platformFeeVnd;
    booking.expertEarningVnd = expertEarningVnd;
    booking.postSessionNotes = dto?.postSessionNotes?.trim() || null;
    booking.status = 'COMPLETED';
    booking.checkedOutAt = new Date();

    return this.saveAndHydrate(booking);
  }
}

