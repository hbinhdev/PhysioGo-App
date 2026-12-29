import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  AvailabilitySlotsResponse,
  PaginatedResponse,
  PublicExpertDetail,
  PublicExpertReviewsResponse,
  PublicExpertSummary,
  PublicServicePackage,
  WeeklyScheduleSlot,
} from '@app/shared';
import { User } from '../auth/entities/user.entity.js';
import { ExpertServicePackageEntity } from '../services/entities/expert-service-package.entity.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { buildDefaultWeeklySlots } from '../users/default-weekly-slots.js';
import { ExpertAvailability } from '../users/entities/expert-availability.entity.js';
import { Document } from '../providers/entities/provider-documents.entity.js';
import { Application } from '../providers/entities/provider-applications.entity.js';
import { Provider } from '../providers/entities/providers.entity.js';
import { Specialty } from '../providers/entities/specialties.entity.js';
import {
  EXPERT_APPROVAL_SQL,
  hasEligibleExpertApproval,
} from '../providers/expert-approval.js';
import { ExpertProfile } from '../users/entities/expert-profile.entity.js';
import {
  AVAILABILITY_SLOT_PROVIDER,
  type AvailabilitySlotProvider,
  getDayOfWeekForDateStr,
  getVietnamTodayAndMinutes,
  isValidCalendarDateStr,
} from './availability-slot.provider.js';
import type {
  AvailabilitySlotsQueryDto,
  ExpertDetailQueryDto,
  ReviewsQueryDto,
  SearchExpertsQueryDto,
} from './dto/search-experts.dto.js';
import {
  calculateEstimatedTravelFeeVnd,
  escapeLikePattern,
  getBoundingBox,
  haversineDistanceKm,
  roundTo1Decimal,
} from './geo.util.js';

const MAX_SUPPORTED_RADIUS_KM = 50;
const HOME_DEFAULT_BUFFER_MINUTES = 45;
const CLINIC_DEFAULT_BUFFER_MINUTES = 15;

interface CandidateExpertRow {
  id: string;
  total: string;
  displayName: string;
  avatarUrl: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  specialtyTier: 'STRETCHING' | 'PHYSIOTHERAPY';
  yearsOfExperience: number;
  bio: string | null;
  district: string | null;
  acceptsHome: boolean;
  acceptsClinic: boolean;
  maxRadiusKm: number;
  freeTravelRadiusKm: number;
  extraKmFeeVnd: number;
  rawDistanceKm: number | null;
  ratingAvg: string | number;
  ratingCount: number;
  minPriceVnd: string | number;
}

@Injectable()
export class ExpertsService {
  constructor(
    @InjectRepository(ExpertProfile)
    private readonly expertProfileRepo: Repository<ExpertProfile>,
    @InjectRepository(Document)
    private readonly documentRepo: Repository<Document>,
    @InjectRepository(ExpertAvailability)
    private readonly availabilityRepo: Repository<ExpertAvailability>,
    @InjectRepository(ExpertServicePackageEntity)
    private readonly packageRepo: Repository<ExpertServicePackageEntity>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @Inject(AVAILABILITY_SLOT_PROVIDER)
    private readonly slotProvider: AvailabilitySlotProvider,
    @Optional()
    private readonly uploadsService?: UploadsService,
  ) {}

  private resolveAvatarUrl(raw: string | null): string | null {
    if (!raw) return null;
    if (/(^|\/)private(\/|$)/i.test(raw)) return null;
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    return this.uploadsService?.getSignedReadUrl(raw) ?? null;
  }

  private assertValidPriceRange(minPrice?: number, maxPrice?: number): void {
    if (minPrice != null && maxPrice != null && minPrice > maxPrice) {
      throw new BadRequestException({
        code: 'INVALID_PRICE_RANGE',
        message: 'Giá tối thiểu không được lớn hơn giá tối đa.',
      });
    }
  }

  private assertValidCoordinatesPair(lat?: number, lng?: number): boolean {
    const hasLat = typeof lat === 'number' && Number.isFinite(lat);
    const hasLng = typeof lng === 'number' && Number.isFinite(lng);
    if (hasLat !== hasLng) {
      throw new BadRequestException({
        code: 'COORDINATES_REQUIRED_FOR_HOME',
        message: 'Vui lòng cung cấp đồng thời cả vĩ độ (lat) và kinh độ (lng).',
      });
    }
    return hasLat && hasLng;
  }

  private async findActiveApprovedExpert(expertProfileId: string): Promise<{
    profile: ExpertProfile;
    user: Pick<User, 'id' | 'fullName' | 'avatarUrl' | 'gender' | 'district'>;
  }> {
    const profile = await this.expertProfileRepo.findOne({
      where: { id: expertProfileId, verificationStatus: 'APPROVED' },
      select: {
        id: true,
        userId: true,
        specialtyTier: true,
        yearsOfExperience: true,
        serviceMode: true,
        bio: true,
        verificationStatus: true,
        acceptsHome: true,
        acceptsClinic: true,
        maxRadiusKm: true,
        freeTravelRadiusKm: true,
        extraKmFeeVnd: true,
        bufferMinutes: true,
        baseLat: true,
        baseLng: true,
        clinicAddress: true,
        clinicDistrict: true,
        district: true,
        ratingAvg: true,
        ratingCount: true,
      },
    });
    if (!profile) {
      throw new NotFoundException({
        code: 'EXPERT_NOT_FOUND',
        message: 'Không tìm thấy chuyên gia hoặc hồ sơ chưa được duyệt.',
      });
    }

    const user = await this.userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.fullName', 'u.avatarUrl', 'u.gender', 'u.district'])
      .where('u.id = :userId', { userId: profile.userId })
      .andWhere(
        `(u.status = 'ACTIVE' OR (u.status = 'SUSPENDED' AND u."suspendedUntil" <= now()))`,
      )
      .getOne();

    if (!user) {
      throw new NotFoundException({
        code: 'EXPERT_NOT_FOUND',
        message: 'Không tìm thấy chuyên gia khả dụng.',
      });
    }

    const eligible = await hasEligibleExpertApproval(
      this.expertProfileRepo.manager,
      profile.userId,
      profile.specialtyTier,
    );
    if (!eligible) {
      throw new NotFoundException({
        code: 'EXPERT_NOT_FOUND',
        message: 'Hồ sơ chuyên gia hiện không còn hiệu lực phê duyệt.',
      });
    }

    return { profile, user };
  }

  async searchExperts(
    query: SearchExpertsQueryDto,
  ): Promise<PaginatedResponse<PublicExpertSummary>> {
    this.assertValidPriceRange(query.minPrice, query.maxPrice);
    const hasCoords = this.assertValidCoordinatesPair(query.lat, query.lng);

    if (query.serviceMode === 'HOME' && !hasCoords) {
      throw new BadRequestException({
        code: 'COORDINATES_REQUIRED_FOR_HOME',
        message:
          'Vui lòng chọn địa chỉ hoặc bật vị trí GPS khi tìm dịch vụ Tại nhà.',
      });
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const priceColumn =
      query.serviceMode === 'HOME'
        ? 'pkg.home_price_vnd'
        : 'pkg.clinic_price_vnd';

    const qb = this.expertProfileRepo
      .createQueryBuilder('ep')
      .innerJoin(User, 'u', 'u.id = ep.user_id')
      .innerJoin(Provider, 'p', 'p."userId" = ep.user_id')
      .innerJoin(Application, 'app', 'app."providerId" = p.id')
      .innerJoin(
        ExpertServicePackageEntity,
        'pkg',
        `pkg.user_id = ep.user_id AND pkg.specialty_tier = ep.specialty_tier AND pkg.is_active = true AND ${priceColumn} IS NOT NULL`,
      )
      .where(`ep.verification_status = 'APPROVED'`)
      .andWhere(
        `(u.status = 'ACTIVE' OR (u.status = 'SUSPENDED' AND u."suspendedUntil" <= now()))`,
      )
      .andWhere(EXPERT_APPROVAL_SQL);

    if (query.serviceMode === 'HOME') {
      qb.andWhere('ep.accepts_home = true');
      const box = getBoundingBox(
        query.lat!,
        query.lng!,
        MAX_SUPPORTED_RADIUS_KM,
      );
      qb.andWhere('ep.base_lat IS NOT NULL AND ep.base_lng IS NOT NULL')
        .andWhere('ep.base_lat BETWEEN :minLat AND :maxLat', {
          minLat: box.minLat,
          maxLat: box.maxLat,
        })
        .andWhere('ep.base_lng BETWEEN :minLng AND :maxLng', {
          minLng: box.minLng,
          maxLng: box.maxLng,
        });
    } else {
      qb.andWhere('ep.accepts_clinic = true');
    }

    if (query.specialtyTier) {
      qb.andWhere('ep.specialty_tier = :specialtyTier', {
        specialtyTier: query.specialtyTier,
      });
    }

    if (query.gender) {
      qb.andWhere('u.gender = :gender', { gender: query.gender });
    }

    if (query.minPrice != null) {
      qb.andWhere(`${priceColumn} >= :minPrice`, { minPrice: query.minPrice });
    }

    if (query.maxPrice != null) {
      qb.andWhere(`${priceColumn} <= :maxPrice`, { maxPrice: query.maxPrice });
    }

    const districtExpr =
      query.serviceMode === 'CLINIC'
        ? 'ep.clinic_district'
        : 'COALESCE(ep.district, u.district)';

    if (query.district?.trim()) {
      const escapedDistrict = `%${escapeLikePattern(query.district.trim())}%`;
      qb.andWhere(`COALESCE(${districtExpr}, '') ILIKE :district ESCAPE '\\'`, {
        district: escapedDistrict,
      });
    }

    if (query.q?.trim()) {
      const escapedQ = `%${escapeLikePattern(query.q.trim())}%`;
      if (query.serviceMode === 'CLINIC') {
        qb.andWhere(
          `(COALESCE(u.full_name, '') ILIKE :search ESCAPE '\\' OR COALESCE(ep.bio, '') ILIKE :search ESCAPE '\\' OR COALESCE(ep.clinic_district, '') ILIKE :search ESCAPE '\\' OR COALESCE(ep.clinic_address, '') ILIKE :search ESCAPE '\\' OR pkg.name ILIKE :search ESCAPE '\\')`,
          { search: escapedQ },
        );
      } else {
        qb.andWhere(
          `(COALESCE(u.full_name, '') ILIKE :search ESCAPE '\\' OR COALESCE(ep.bio, '') ILIKE :search ESCAPE '\\' OR COALESCE(ep.district, u.district, '') ILIKE :search ESCAPE '\\' OR pkg.name ILIKE :search ESCAPE '\\')`,
          { search: escapedQ },
        );
      }
    }

    // Compare unrounded Haversine distance before counting and paging. NULL
    // clinic coordinates must sort last (Postgres LEAST ignores nulls).
    const distance = hasCoords
      ? `CASE WHEN ep.base_lat IS NOT NULL AND ep.base_lng IS NOT NULL THEN
          12742 * asin(sqrt(least(1,
            sin(radians(ep.base_lat - :lat) / 2)^2 +
            cos(radians(:lat)) * cos(radians(ep.base_lat)) *
            sin(radians(ep.base_lng - :lng) / 2)^2
          ))) END`
      : 'NULL::double precision';
    if (hasCoords) qb.setParameters({ lat: query.lat, lng: query.lng });
    if (query.serviceMode === 'HOME') {
      qb.andWhere(`${distance} <= ep.max_radius_km`);
    }

    qb.select([
      'ep.id AS "id"',
      'COUNT(*) OVER() AS "total"',
      `${distance} AS "rawDistanceKm"`,
      `COALESCE(u.full_name, 'Chuyên gia PhysioGo') AS "displayName"`,
      'u.avatar_url AS "avatarUrl"',
      'u.gender AS "gender"',
      'ep.specialty_tier AS "specialtyTier"',
      'ep.years_of_experience AS "yearsOfExperience"',
      'ep.bio AS "bio"',
      `${districtExpr} AS "district"`,
      'ep.accepts_home AS "acceptsHome"',
      'ep.accepts_clinic AS "acceptsClinic"',
      'ep.max_radius_km AS "maxRadiusKm"',
      'ep.free_travel_radius_km AS "freeTravelRadiusKm"',
      'ep.extra_km_fee_vnd AS "extraKmFeeVnd"',
      'ep.rating_avg AS "ratingAvg"',
      'ep.rating_count AS "ratingCount"',
      `MIN(${priceColumn}) AS "minPriceVnd"`,
    ])
      .groupBy('ep.id')
      .addGroupBy('u.id');

    const sort = query.sortBy ?? (hasCoords ? 'DISTANCE' : 'RATING_DESC');
    if (sort === 'DISTANCE' && hasCoords) {
      qb.orderBy('"rawDistanceKm"', 'ASC', 'NULLS LAST');
    } else if (sort === 'PRICE_ASC' || sort === 'PRICE_DESC') {
      qb.orderBy('"minPriceVnd"', sort === 'PRICE_ASC' ? 'ASC' : 'DESC');
    } else {
      qb.orderBy('ep.rating_avg', 'DESC').addOrderBy('ep.rating_count', 'DESC');
    }
    const offset = (page - 1) * limit;
    const rows = await qb
      .addOrderBy('ep.id', 'ASC')
      .limit(limit)
      .offset(offset)
      .getRawMany<CandidateExpertRow>();
    // An out-of-range page has no row carrying the window count.
    const total = rows.length
      ? Number(rows[0].total)
      : offset
        ? await qb.getCount()
        : 0;
    const items = rows.map((row): PublicExpertSummary => {
      const distanceKm =
        row.rawDistanceKm == null ? null : roundTo1Decimal(row.rawDistanceKm);
      const estimatedTravelFeeVnd =
        query.serviceMode === 'HOME' && distanceKm != null
          ? calculateEstimatedTravelFeeVnd(
              distanceKm,
              Number(row.freeTravelRadiusKm),
              Number(row.extraKmFeeVnd),
            )
          : query.serviceMode === 'CLINIC'
            ? 0
            : null;

      return {
        id: row.id,
        displayName: row.displayName,
        avatarUrl: this.resolveAvatarUrl(row.avatarUrl),
        gender: row.gender,
        specialtyTier: row.specialtyTier,
        yearsOfExperience: Number(row.yearsOfExperience),
        bio: row.bio,
        district: row.district,
        acceptsHome: Boolean(row.acceptsHome),
        acceptsClinic: Boolean(row.acceptsClinic),
        maxRadiusKm: Number(row.maxRadiusKm),
        ratingAvg: Number(row.ratingAvg),
        ratingCount: Number(row.ratingCount),
        verifiedBadge: true,
        minPriceVnd: Number(row.minPriceVnd),
        distanceKm,
        distanceSource: distanceKm != null ? 'HAVERSINE' : null,
        estimatedTravelFeeVnd,
      };
    });
    return { items, total, page, limit };
  }

  async getExpertDetail(
    expertProfileId: string,
    query: ExpertDetailQueryDto = {},
  ): Promise<PublicExpertDetail> {
    const hasCoords = this.assertValidCoordinatesPair(query.lat, query.lng);
    const { profile, user } =
      await this.findActiveApprovedExpert(expertProfileId);

    const [credentials, packages, availabilities] = await Promise.all([
      // Only the reviewed specialty name is authoritative, not a user-entered title.
      this.documentRepo
        .createQueryBuilder('doc')
        .innerJoin(Application, 'app', 'app.id = doc.applicationId')
        .innerJoin(Provider, 'provider', 'provider.id = app.providerId')
        .innerJoin(
          Specialty,
          's',
          's.id = doc.specialtyId AND s.id = ANY(app.approved)',
        )
        .select(['doc.id AS "id"', 's.name AS "title"'])
        .where('provider.userId = :userId', { userId: profile.userId })
        .andWhere(`provider.operation = 'ACTIVE' AND app.status = 'APPROVED'`)
        .andWhere(`doc.kind = 'CERTIFICATE' AND doc.status = 'APPROVED'`)
        .andWhere('(doc.expiresAt IS NULL OR doc.expiresAt > now())')
        .orderBy('doc.createdAt', 'ASC')
        .getRawMany<{ id: string; title: string }>(),
      this.packageRepo.find({
        where: {
          userId: profile.userId,
          specialtyTier: profile.specialtyTier,
          isActive: true,
        },
        order: { createdAt: 'ASC' },
      }),
      this.availabilityRepo.find({
        where: { userId: profile.userId },
        order: { dayOfWeek: 'ASC' },
      }),
    ]);

    const homePackages: PublicServicePackage[] = [];
    const clinicPackages: PublicServicePackage[] = [];

    for (const pkg of packages) {
      if (profile.acceptsHome && pkg.homePriceVnd != null) {
        homePackages.push({
          id: pkg.id,
          name: pkg.name,
          description: pkg.description,
          specialtyTier: pkg.specialtyTier,
          durationMinutes: pkg.durationMinutes,
          priceVnd: pkg.homePriceVnd,
        });
      }
      if (profile.acceptsClinic && pkg.clinicPriceVnd != null) {
        clinicPackages.push({
          id: pkg.id,
          name: pkg.name,
          description: pkg.description,
          specialtyTier: pkg.specialtyTier,
          durationMinutes: pkg.durationMinutes,
          priceVnd: pkg.clinicPriceVnd,
        });
      }
    }

    const weeklySchedule: WeeklyScheduleSlot[] =
      availabilities.length > 0
        ? availabilities.map((slot) => ({
            dayOfWeek: slot.dayOfWeek,
            enabled: slot.enabled,
            startTime: slot.startTime,
            endTime: slot.endTime,
            serviceMode: slot.serviceMode,
          }))
        : buildDefaultWeeklySlots(profile.serviceMode);

    const rawDistanceKm =
      hasCoords && profile.baseLat != null && profile.baseLng != null
        ? haversineDistanceKm(
            query.lat!,
            query.lng!,
            Number(profile.baseLat),
            Number(profile.baseLng),
          )
        : null;

    const distanceKm =
      rawDistanceKm != null ? roundTo1Decimal(rawDistanceKm) : null;

    const withinServiceRadius =
      profile.acceptsHome && rawDistanceKm != null
        ? rawDistanceKm <= Number(profile.maxRadiusKm)
        : null;

    const estimatedTravelFeeVnd = profile.acceptsHome
      ? distanceKm != null
        ? calculateEstimatedTravelFeeVnd(
            distanceKm,
            Number(profile.freeTravelRadiusKm),
            Number(profile.extraKmFeeVnd),
          )
        : null
      : profile.acceptsClinic
        ? 0
        : null;

    return {
      id: profile.id,
      displayName: user.fullName || 'Chuyên gia PhysioGo',
      avatarUrl: this.resolveAvatarUrl(user.avatarUrl),
      gender: user.gender,
      specialtyTier: profile.specialtyTier,
      yearsOfExperience: profile.yearsOfExperience,
      bio: profile.bio,
      district: profile.district ?? user.district,
      clinicAddress: profile.acceptsClinic ? profile.clinicAddress : null,
      clinicDistrict: profile.acceptsClinic ? profile.clinicDistrict : null,
      acceptsHome: profile.acceptsHome,
      acceptsClinic: profile.acceptsClinic,
      maxRadiusKm: profile.maxRadiusKm,
      freeTravelRadiusKm: profile.freeTravelRadiusKm,
      extraKmFeeVnd: profile.extraKmFeeVnd,
      bufferMinutes: profile.bufferMinutes,
      ratingAvg: Number(profile.ratingAvg),
      ratingCount: profile.ratingCount,
      verifiedBadge: true,
      distanceKm,
      withinServiceRadius,
      estimatedTravelFeeVnd,
      credentials: credentials.map((c) => ({
        id: c.id,
        title: c.title,
        verified: true,
      })),
      homePackages,
      clinicPackages,
      weeklySchedule,
    };
  }

  async getAvailabilitySlots(
    expertProfileId: string,
    query: AvailabilitySlotsQueryDto,
  ): Promise<AvailabilitySlotsResponse> {
    if (!isValidCalendarDateStr(query.date)) {
      throw new BadRequestException({
        code: 'INVALID_DATE',
        message: 'Ngày không hợp lệ (định dạng YYYY-MM-DD).',
      });
    }

    const vnNow = getVietnamTodayAndMinutes();
    if (query.date < vnNow.dateStr) {
      throw new BadRequestException({
        code: 'INVALID_DATE_PAST',
        message: 'Không thể xem khung giờ trống của ngày trong quá khứ.',
      });
    }

    const { profile } = await this.findActiveApprovedExpert(expertProfileId);

    if (
      (query.serviceMode === 'HOME' && !profile.acceptsHome) ||
      (query.serviceMode === 'CLINIC' && !profile.acceptsClinic)
    ) {
      throw new BadRequestException({
        code: 'SERVICE_MODE_NOT_SUPPORTED',
        message: 'Chuyên gia hiện không nhận hình thức dịch vụ đã chọn.',
      });
    }

    const pkg = await this.packageRepo.findOne({
      where: {
        id: query.packageId,
        userId: profile.userId,
        specialtyTier: profile.specialtyTier,
        isActive: true,
      },
    });
    const modePrice =
      query.serviceMode === 'HOME' ? pkg?.homePriceVnd : pkg?.clinicPriceVnd;
    if (!pkg || modePrice == null) {
      throw new NotFoundException({
        code: 'PACKAGE_NOT_FOUND',
        message: 'Gói dịch vụ không khả dụng cho hình thức đã chọn.',
      });
    }

    const dayOfWeek = getDayOfWeekForDateStr(query.date);
    const savedSchedule = await this.availabilityRepo.findOne({
      where: { userId: profile.userId, dayOfWeek },
    });
    const schedule = savedSchedule
      ? {
          dayOfWeek: savedSchedule.dayOfWeek,
          enabled: savedSchedule.enabled,
          startTime: savedSchedule.startTime,
          endTime: savedSchedule.endTime,
          serviceMode: savedSchedule.serviceMode,
        }
      : (await this.availabilityRepo.count({
            where: { userId: profile.userId },
          })) === 0
        ? (buildDefaultWeeklySlots(profile.serviceMode).find(
            (slot) => slot.dayOfWeek === dayOfWeek,
          ) ?? null)
        : null;

    const bufferMinutes = Math.max(
      profile.bufferMinutes,
      query.serviceMode === 'HOME'
        ? HOME_DEFAULT_BUFFER_MINUTES
        : CLINIC_DEFAULT_BUFFER_MINUTES,
    );

    const generated = await this.slotProvider.generateSlots({
      expertProfileId: profile.id,
      date: query.date,
      serviceMode: query.serviceMode,
      durationMinutes: pkg.durationMinutes,
      bufferMinutes,
      schedule,
    });

    return {
      expertId: profile.id,
      date: query.date,
      serviceMode: query.serviceMode,
      durationMinutes: pkg.durationMinutes,
      bufferMinutes,
      slotSource: generated.slotSource,
      slots: generated.slots,
    };
  }

  async getExpertReviews(
    expertProfileId: string,
    query: ReviewsQueryDto,
  ): Promise<PublicExpertReviewsResponse> {
    await this.findActiveApprovedExpert(expertProfileId);
    // Returns empty list until T-13 (booking_reviews table) is implemented.
    return {
      items: [],
      total: 0,
      page: query.page ?? 1,
      limit: query.limit ?? 10,
    };
  }
}
