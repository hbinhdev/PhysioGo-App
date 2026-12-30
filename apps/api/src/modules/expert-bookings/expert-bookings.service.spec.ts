import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../auth/entities/user.entity.js';
import {
  calculateHaversineMeters,
  ExpertBookingsService,
} from './expert-bookings.service.js';

describe('ExpertBookingsService', () => {
  let service: ExpertBookingsService;
  let bookingRepo: Record<string, ReturnType<typeof vi.fn>>;
  let screeningRepo: Record<string, ReturnType<typeof vi.fn>>;
  let sessionNoteRepo: Record<string, ReturnType<typeof vi.fn>>;
  let userRepo: Record<string, ReturnType<typeof vi.fn>>;
  let walletService: {
    creditBookingEarning: ReturnType<typeof vi.fn>;
    deductPlatformFee: ReturnType<typeof vi.fn>;
  };

  const now = new Date('2026-12-24T10:00:00Z');

  beforeEach(() => {
    bookingRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      create: vi.fn((d) => ({ id: 'bk-1', ...d })),
      save: vi.fn((entity) => Promise.resolve(entity)),
    };
    screeningRepo = {
      find: vi.fn().mockResolvedValue([
        {
          bookingId: 'bk-1',
          painAreas: ['Cổ vai gáy'],
          painLevel: 7,
          medicalAlerts: ['Thoát vị đĩa đệm'],
          notes: 'Đau khi ngồi lâu',
        },
      ]),
      create: vi.fn((d) => d),
      save: vi.fn((d) => Promise.resolve(d)),
    };
    sessionNoteRepo = {
      find: vi.fn().mockResolvedValue([]),
      upsert: vi.fn().mockResolvedValue({}),
    };
    userRepo = {
      find: vi.fn().mockResolvedValue([
        {
          id: 'client-1',
          email: 'khach@example.com',
          fullName: 'Nguyen Van A',
          phone: '0901234567',
        },
      ]),
    };

    walletService = {
      creditBookingEarning: vi.fn().mockResolvedValue(undefined),
      deductPlatformFee: vi.fn().mockResolvedValue(undefined),
    };

    service = new ExpertBookingsService(
      bookingRepo as never,
      screeningRepo as never,
      sessionNoteRepo as never,
      userRepo as never,
      walletService as never,
    );
  });

  it('rejects non-expert roles', async () => {
    await expect(
      service.getExpertBookings('client-1', Role.Client),
    ).rejects.toThrow(ForbiddenException);
  });

  it('computes Haversine distance accurately', () => {
    const samePoint = calculateHaversineMeters(16.0544, 108.2022, 16.0544, 108.2022);
    expect(samePoint).toBe(0);

    const nearby = calculateHaversineMeters(16.0544, 108.2022, 16.0554, 108.2022);
    expect(nearby).toBeGreaterThan(100);
    expect(nearby).toBeLessThan(120);
  });

  it('transitions CONFIRMED -> ON_THE_WAY on depart', async () => {
    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-1',
      clientId: 'client-1',
      expertId: 'expert-1',
      servicePackageId: null,
      serviceName: 'Giãn cơ',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'CONFIRMED',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: '128 Nguyễn Văn Linh',
      targetLat: 16.0544,
      targetLng: 108.2022,
      totalPriceVnd: 350000,
      departedAt: null,
      checkedInAt: null,
      checkedInLat: null,
      checkedInLng: null,
      checkedInDistanceMeters: null,
      checkedOutAt: null,
    });

    const res = await service.departBooking('expert-1', Role.Expert, 'bk-1');
    expect(res.status).toBe('ON_THE_WAY');
    expect(res.departedAt).toBeTruthy();
    expect(res.screening?.medicalAlerts).toContain('Thoát vị đĩa đệm');
  });

  it('rejects check-in when checkInPhotoUrl is missing', async () => {
    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-1',
      clientId: 'client-1',
      expertId: 'expert-1',
      servicePackageId: null,
      serviceName: 'Giãn cơ',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'ON_THE_WAY',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: '128 Nguyễn Văn Linh',
      targetLat: 16.0544,
      targetLng: 108.2022,
      totalPriceVnd: 350000,
    });

    await expect(
      service.checkInBooking('expert-1', Role.Expert, 'bk-1', {
        checkInPhotoUrl: '   ',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('checks in with check-in photo and checks out to COMPLETED', async () => {
    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-1',
      clientId: 'client-1',
      expertId: 'expert-1',
      servicePackageId: null,
      serviceName: 'Giãn cơ',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'ON_THE_WAY',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: '128 Nguyễn Văn Linh',
      targetLat: 16.0544,
      targetLng: 108.2022,
      totalPriceVnd: 350000,
      departedAt: now,
      checkedInAt: null,
      checkedInLat: null,
      checkedInLng: null,
      checkedInDistanceMeters: null,
      checkInPhotoUrl: null,
      checkedOutAt: null,
    });

    const checkedIn = await service.checkInBooking(
      'expert-1',
      Role.Expert,
      'bk-1',
      { checkInPhotoUrl: 'https://res.cloudinary.com/demo/checkin.jpg' },
    );
    expect(checkedIn.status).toBe('CHECKED_IN');
    expect(checkedIn.checkInPhotoUrl).toBe(
      'https://res.cloudinary.com/demo/checkin.jpg',
    );

    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-1',
      clientId: 'client-1',
      expertId: 'expert-1',
      servicePackageId: null,
      serviceName: 'Giãn cơ',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'CHECKED_IN',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: '128 Nguyễn Văn Linh',
      targetLat: 16.0544,
      targetLng: 108.2022,
      totalPriceVnd: 350000,
      departedAt: now,
      checkedInAt: now,
      checkedInLat: 16.0548,
      checkedInLng: 108.2024,
      checkedInDistanceMeters: 49,
      checkedOutAt: null,
    });

    const checkedOut = await service.checkOutBooking(
      'expert-1',
      Role.Expert,
      'bk-1',
    );
    expect(checkedOut.status).toBe('COMPLETED');
    expect(checkedOut.checkedOutAt).toBeTruthy();
    expect(checkedOut.platformFeeVnd).toBe(52500);
    expect(checkedOut.expertEarningVnd).toBe(297500);
    expect(walletService.creditBookingEarning).toHaveBeenCalledWith(
      'expert-1',
      'bk-1',
      297500,
      'Giãn cơ',
    );
  });

  it('deducts platform fee on CASH checkout and saves post-session notes', async () => {
    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-cash',
      clientId: 'client-1',
      expertId: 'expert-1',
      servicePackageId: null,
      serviceName: 'Giãn cơ tiền mặt',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'CHECKED_IN',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: '128 Nguyễn Văn Linh',
      totalPriceVnd: 400000,
      paymentMethod: 'CASH',
      platformFeeVnd: 0,
      expertEarningVnd: 0,
    });

    const checkedOut = await service.checkOutBooking(
      'expert-1',
      Role.Expert,
      'bk-cash',
      { postSessionNotes: 'Khách đỡ căng cơ cổ, hướng dẫn giãn cơ tại nhà.' },
    );

    expect(checkedOut.status).toBe('COMPLETED');
    expect(checkedOut.platformFeeVnd).toBe(60000);
    expect(checkedOut.expertEarningVnd).toBe(340000);
    expect(checkedOut.postSessionNotes).toBe(
      'Khách đỡ căng cơ cổ, hướng dẫn giãn cơ tại nhà.',
    );
    expect(walletService.deductPlatformFee).toHaveBeenCalledWith(
      'expert-1',
      'bk-cash',
      60000,
      'Giãn cơ tiền mặt',
    );
  });

  it('accepts, rejects, and cancels bookings according to workflow rules', async () => {
    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-p1',
      clientId: 'client-1',
      expertId: 'expert-1',
      serviceName: 'Vật lý trị liệu',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'PENDING_ACCEPTANCE',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: 'Đà Nẵng',
      totalPriceVnd: 300000,
      paymentMethod: 'ONLINE',
      platformFeeVnd: 45000,
      expertEarningVnd: 255000,
    });

    const accepted = await service.acceptBooking('expert-1', Role.Expert, 'bk-p1');
    expect(accepted.status).toBe('CONFIRMED');

    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-p2',
      clientId: 'client-1',
      expertId: 'expert-1',
      serviceName: 'Vật lý trị liệu',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'PENDING_ACCEPTANCE',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: 'Đà Nẵng',
      totalPriceVnd: 300000,
      paymentMethod: 'ONLINE',
      platformFeeVnd: 45000,
      expertEarningVnd: 255000,
    });

    const rejected = await service.rejectBooking('expert-1', Role.Expert, 'bk-p2', {
      reason: 'Khách có chống chỉ định thoát vị cấp',
    });
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.rejectionReason).toBe('Khách có chống chỉ định thoát vị cấp');

    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-c1',
      clientId: 'client-1',
      expertId: 'expert-1',
      serviceName: 'Giãn cơ',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'CONFIRMED',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: 'Đà Nẵng',
      totalPriceVnd: 300000,
      paymentMethod: 'ONLINE',
      platformFeeVnd: 45000,
      expertEarningVnd: 255000,
    });

    const cancelled = await service.cancelBooking('expert-1', Role.Expert, 'bk-c1', {
      reason: 'Lý do cá nhân đột xuất',
    });
    expect(cancelled.status).toBe('CANCELLED');
  });

  it('throws NotFoundException for unknown booking', async () => {
    bookingRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.departBooking('expert-1', Role.Expert, 'missing'),
    ).rejects.toThrow(NotFoundException);
  });

  it('saves 3-field SOAP session note after booking is COMPLETED', async () => {
    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-done',
      clientId: 'client-1',
      expertId: 'expert-1',
      servicePackageId: null,
      serviceName: 'Phục hồi khớp gối',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'COMPLETED',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: '128 Nguyễn Văn Linh',
      totalPriceVnd: 400000,
      paymentMethod: 'ONLINE',
      platformFeeVnd: 60000,
      expertEarningVnd: 340000,
    });
    sessionNoteRepo.find.mockResolvedValueOnce([
      {
        bookingId: 'bk-done',
        expertId: 'expert-1',
        muscleJointAssessment: 'Giảm co cứng cơ tứ đầu đùi',
        techniquesPerformed: 'Giải phóng cơ, vận động khớp gối thụ động',
        homeExercises: 'Co duỗi gối nhẹ 3 hiệp x 10 lần/ngày',
        updatedAt: now,
      },
    ]);

    const updated = await service.upsertSessionNote(
      'expert-1',
      Role.Expert,
      'bk-done',
      {
        muscleJointAssessment: 'Giảm co cứng cơ tứ đầu đùi',
        techniquesPerformed: 'Giải phóng cơ, vận động khớp gối thụ động',
        homeExercises: 'Co duỗi gối nhẹ 3 hiệp x 10 lần/ngày',
      },
    );

    expect(sessionNoteRepo.upsert).toHaveBeenCalledWith(
      {
        bookingId: 'bk-done',
        expertId: 'expert-1',
        muscleJointAssessment: 'Giảm co cứng cơ tứ đầu đùi',
        techniquesPerformed: 'Giải phóng cơ, vận động khớp gối thụ động',
        homeExercises: 'Co duỗi gối nhẹ 3 hiệp x 10 lần/ngày',
      },
      ['bookingId'],
    );
    expect(updated.sessionNote).toEqual({
      muscleJointAssessment: 'Giảm co cứng cơ tứ đầu đùi',
      techniquesPerformed: 'Giải phóng cơ, vận động khớp gối thụ động',
      homeExercises: 'Co duỗi gối nhẹ 3 hiệp x 10 lần/ngày',
      updatedAt: now.toISOString(),
    });
    expect(updated.postSessionNotes).toContain('Giảm co cứng cơ tứ đầu đùi');
  });

  it('rejects SOAP session note when booking is not COMPLETED', async () => {
    bookingRepo.findOne.mockResolvedValueOnce({
      id: 'bk-active',
      clientId: 'client-1',
      expertId: 'expert-1',
      serviceName: 'Giãn cơ',
      durationMinutes: 60,
      serviceMode: 'HOME',
      status: 'CHECKED_IN',
      scheduledStart: now,
      scheduledEnd: new Date(now.getTime() + 3600_000),
      addressText: '128 Nguyễn Văn Linh',
      totalPriceVnd: 300000,
    });

    await expect(
      service.upsertSessionNote('expert-1', Role.Expert, 'bk-active', {
        muscleJointAssessment: 'Cơ vai căng',
        techniquesPerformed: 'Giãn cơ',
        homeExercises: 'Xoay vai',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

