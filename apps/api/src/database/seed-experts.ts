import { fileURLToPath } from 'node:url';
import type { DataSource } from 'typeorm';
import { SPECIALTY_NAMES_BY_TIER } from '../modules/providers/expert-approval.js';

interface SeedExpertSpec {
  email: string;
  fullName: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  specialtyTier: 'STRETCHING' | 'PHYSIOTHERAPY';
  yearsOfExperience: number;
  serviceMode: 'HOME' | 'CLINIC' | 'BOTH';
  acceptsHome: boolean;
  acceptsClinic: boolean;
  district: string;
  baseLat: number;
  baseLng: number;
  baseAddress: string;
  clinicAddress: string | null;
  maxRadiusKm: number;
  freeTravelRadiusKm: number;
  extraKmFeeVnd: number;
  bufferMinutes: number;
  ratingAvg: number;
  ratingCount: number;
  bio: string;
  credentials: string[];
  packages: Array<{
    name: string;
    description: string;
    durationMinutes: number;
    homePriceVnd: number | null;
    clinicPriceVnd: number | null;
  }>;
}

const SEED_EXPERTS: SeedExpertSpec[] = [
  {
    email: 'seed.khoa.nguyen@physiogo.local',
    fullName: 'BS. Nguyễn Minh Khoa',
    gender: 'MALE',
    specialtyTier: 'PHYSIOTHERAPY',
    yearsOfExperience: 6,
    serviceMode: 'BOTH',
    acceptsHome: true,
    acceptsClinic: true,
    district: 'Quận Hải Châu, Đà Nẵng',
    baseLat: 16.0604,
    baseLng: 108.2216,
    baseAddress: '112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
    clinicAddress: '112 Nguyễn Văn Linh, P. Nam Dương, Q. Hải Châu, Đà Nẵng',
    maxRadiusKm: 12,
    freeTravelRadiusKm: 3,
    extraKmFeeVnd: 15000,
    bufferMinutes: 15,
    ratingAvg: 4.9,
    ratingCount: 42,
    bio: 'Cử nhân Vật lý trị liệu chuyên phục hồi cột sống cổ, thắt lưng và chấn thương thể thao.',
    credentials: [
      'Cử nhân Vật lý trị liệu — ĐH Kỹ thuật Y Dược Đà Nẵng',
      'Chứng chỉ hành nghề Phục hồi chức năng',
    ],
    packages: [
      {
        name: 'Trị liệu cổ vai gáy chuyên sâu',
        description: 'Giải phóng điểm kích hoạt, kéo giãn nhẹ và phục hồi tầm vận động.',
        durationMinutes: 60,
        homePriceVnd: 420000,
        clinicPriceVnd: 350000,
      },
      {
        name: 'Phục hồi cột sống thắt lưng',
        description: 'Đánh giá tư thế, trị liệu bằng tay và bài tập ổn định cơ lõi.',
        durationMinutes: 90,
        homePriceVnd: 580000,
        clinicPriceVnd: 490000,
      },
    ],
  },
  {
    email: 'seed.vy.tran@physiogo.local',
    fullName: 'KTV. Trần Thảo Vy',
    gender: 'FEMALE',
    specialtyTier: 'STRETCHING',
    yearsOfExperience: 4,
    serviceMode: 'HOME',
    acceptsHome: true,
    acceptsClinic: false,
    district: 'Quận Sơn Trà, Đà Nẵng',
    baseLat: 16.0715,
    baseLng: 108.2389,
    baseAddress: 'Đường Phạm Văn Đồng, Sơn Trà, Đà Nẵng',
    clinicAddress: null,
    maxRadiusKm: 10,
    freeTravelRadiusKm: 3,
    extraKmFeeVnd: 12000,
    bufferMinutes: 15,
    ratingAvg: 4.8,
    ratingCount: 28,
    bio: 'Chuyên giãn cơ thể thao sau chạy bộ/gym và giảm mỏi cổ vai gáy cho dân văn phòng.',
    credentials: ['Chứng chỉ Giãn cơ thể thao & Phục hồi vận động FST'],
    packages: [
      {
        name: 'Giãn cơ thư giãn cổ vai gáy',
        description: 'Giảm căng cứng vai gáy do ngồi máy tính lâu, hỗ trợ ngủ ngon.',
        durationMinutes: 60,
        homePriceVnd: 260000,
        clinicPriceVnd: null,
      },
      {
        name: 'Giãn cơ toàn thân sau tập luyện',
        description: 'Tập trung nhóm cơ chân, hông và lưng giúp phục hồi nhanh.',
        durationMinutes: 90,
        homePriceVnd: 360000,
        clinicPriceVnd: null,
      },
    ],
  },
  {
    email: 'seed.nam.le@physiogo.local',
    fullName: 'ThS. Lê Hoàng Nam',
    gender: 'MALE',
    specialtyTier: 'PHYSIOTHERAPY',
    yearsOfExperience: 8,
    serviceMode: 'BOTH',
    acceptsHome: true,
    acceptsClinic: true,
    district: 'Quận Thanh Khê, Đà Nẵng',
    baseLat: 16.0668,
    baseLng: 108.1912,
    baseAddress: '245 Điện Biên Phủ, Thanh Khê, Đà Nẵng',
    clinicAddress: '245 Điện Biên Phủ, P. Chính Gián, Q. Thanh Khê, Đà Nẵng',
    maxRadiusKm: 15,
    freeTravelRadiusKm: 4,
    extraKmFeeVnd: 15000,
    bufferMinutes: 20,
    ratingAvg: 5.0,
    ratingCount: 64,
    bio: 'Thạc sĩ Phục hồi chức năng sau phẫu thuật dây chằng, khớp gối và vai.',
    credentials: [
      'Thạc sĩ Phục hồi chức năng — ĐH Y Dược TP.HCM',
      'Chứng chỉ Dry Needling & Orthopedic Manual Therapy',
    ],
    packages: [
      {
        name: 'Phục hồi chức năng sau chấn thương',
        description: 'Đánh giá biên độ khớp và lên lộ trình tập phục hồi cá nhân hóa.',
        durationMinutes: 60,
        homePriceVnd: 490000,
        clinicPriceVnd: 420000,
      },
      {
        name: 'Trị liệu khớp gối & dây chằng',
        description: 'Chăm sóc chuyên sâu cho người chấn thương thể thao hoặc thoái hóa.',
        durationMinutes: 90,
        homePriceVnd: 650000,
        clinicPriceVnd: 560000,
      },
    ],
  },
  {
    email: 'seed.bao.pham@physiogo.local',
    fullName: 'KTV. Phạm Quốc Bảo',
    gender: 'MALE',
    specialtyTier: 'STRETCHING',
    yearsOfExperience: 3,
    serviceMode: 'HOME',
    acceptsHome: true,
    acceptsClinic: false,
    district: 'Quận Ngũ Hành Sơn, Đà Nẵng',
    baseLat: 16.0289,
    baseLng: 108.2435,
    baseAddress: 'Đường Lê Văn Hiến, Ngũ Hành Sơn, Đà Nẵng',
    clinicAddress: null,
    maxRadiusKm: 9,
    freeTravelRadiusKm: 2,
    extraKmFeeVnd: 10000,
    bufferMinutes: 15,
    ratingAvg: 4.7,
    ratingCount: 19,
    bio: 'Giãn cơ chuyên sâu, giải phóng cân cơ và cân chỉnh tư thế hàng ngày.',
    credentials: ['Chứng chỉ Kỹ thuật viên Giãn cơ & Phục hồi thể chất'],
    packages: [
      {
        name: 'Giãn cơ lưng & hông',
        description: 'Thả lỏng vùng thắt lưng, cơ mông và gân kheo bị bó cứng.',
        durationMinutes: 60,
        homePriceVnd: 240000,
        clinicPriceVnd: null,
      },
    ],
  },
  {
    email: 'seed.lan.do@physiogo.local',
    fullName: 'BS. Đỗ Ngọc Lan',
    gender: 'FEMALE',
    specialtyTier: 'PHYSIOTHERAPY',
    yearsOfExperience: 7,
    serviceMode: 'CLINIC',
    acceptsHome: false,
    acceptsClinic: true,
    district: 'Quận Hải Châu, Đà Nẵng',
    baseLat: 16.0548,
    baseLng: 108.2155,
    baseAddress: '48 Hoàng Diệu, Hải Châu, Đà Nẵng',
    clinicAddress: '48 Hoàng Diệu, P. Phước Ninh, Q. Hải Châu, Đà Nẵng',
    maxRadiusKm: 1,
    freeTravelRadiusKm: 0,
    extraKmFeeVnd: 0,
    bufferMinutes: 15,
    ratingAvg: 4.9,
    ratingCount: 51,
    bio: 'Chuyên trị liệu đau mỏi vai gáy, tê bì tay chân và phục hồi sau sinh tại phòng khám.',
    credentials: [
      'Bác sĩ Y học cổ truyền & Phục hồi chức năng',
      'Chứng chỉ Trị liệu cột sống an toàn',
    ],
    packages: [
      {
        name: 'Trị liệu cột sống tại phòng khám',
        description: 'Kết hợp thiết bị vật lý trị liệu và vận động trị liệu chuẩn y khoa.',
        durationMinutes: 60,
        homePriceVnd: null,
        clinicPriceVnd: 320000,
      },
      {
        name: 'Phục hồi sàn chậu & thắt lưng',
        description: 'Dành cho phụ nữ sau sinh đau lưng, mỏi vùng chậu.',
        durationMinutes: 75,
        homePriceVnd: null,
        clinicPriceVnd: 450000,
      },
    ],
  },
  {
    email: 'seed.minh.hoang@physiogo.local',
    fullName: 'KTV. Hoàng Đức Minh',
    gender: 'MALE',
    specialtyTier: 'STRETCHING',
    yearsOfExperience: 5,
    serviceMode: 'BOTH',
    acceptsHome: true,
    acceptsClinic: true,
    district: 'Quận Cẩm Lệ, Đà Nẵng',
    baseLat: 16.0205,
    baseLng: 108.2044,
    baseAddress: '86 Cách Mạng Tháng 8, Cẩm Lệ, Đà Nẵng',
    clinicAddress: '86 Cách Mạng Tháng 8, P. Khuê Trung, Q. Cẩm Lệ, Đà Nẵng',
    maxRadiusKm: 10,
    freeTravelRadiusKm: 3,
    extraKmFeeVnd: 12000,
    bufferMinutes: 15,
    ratingAvg: 4.8,
    ratingCount: 23,
    bio: 'Hỗ trợ giãn cơ cho người chạy bộ, đạp xe và nhân viên văn phòng khu vực trung tâm.',
    credentials: ['Chứng chỉ Mobility & Assisted Stretching Coach'],
    packages: [
      {
        name: 'Giãn cơ phục hồi 60 phút',
        description: 'Giãn cơ hỗ trợ toàn thân kết hợp hít thở thư giãn.',
        durationMinutes: 60,
        homePriceVnd: 290000,
        clinicPriceVnd: 220000,
      },
    ],
  },
];

const SEED_PLACEHOLDER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export async function seedExperts(targetDataSource: DataSource) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run dev expert seed in production!');
  }

  await targetDataSource.transaction(async (manager) => {
    const specialtyRows: Array<{
      id: string;
      name: string;
      requiresCertificate: boolean;
    }> = await manager.query(
      `SELECT id, name, "requiresCertificate" FROM specialties`,
    );
    const specialtyByName = new Map(specialtyRows.map((s) => [s.name, s]));

    for (const spec of SEED_EXPERTS) {
      const userRows: Array<{ id: string }> = await manager.query(
        `INSERT INTO users (email, role, active, status, full_name, gender, district, profile_completed)
         VALUES ($1, 'EXPERT', true, 'ACTIVE', $2, $3, $4, true)
         ON CONFLICT (email) DO UPDATE SET
           role = 'EXPERT',
           active = true,
           status = 'ACTIVE',
           full_name = EXCLUDED.full_name,
           gender = EXCLUDED.gender,
           district = EXCLUDED.district,
           profile_completed = true
         RETURNING id`,
        [spec.email, spec.fullName, spec.gender, spec.district],
      );
      const userId = userRows[0].id;

      const profileRows: Array<{ id: string }> = await manager.query(
        `INSERT INTO expert_profiles (
           user_id, specialty_tier, years_of_experience, service_mode,
           id_card_number, id_card_front_key, id_card_back_key, bio,
           verification_status, accepts_home, accepts_clinic,
           max_radius_km, extra_km_fee_vnd, buffer_minutes,
           base_lat, base_lng, base_address, clinic_address, clinic_district, district,
           free_travel_radius_km, rating_avg, rating_count
         ) VALUES (
           $1, $2, $3, $4,
           $5, 'seed-private-front', 'seed-private-back', $6,
           'APPROVED', $7, $8,
           $9, $10, $11,
           $12, $13, $14, $15, $16, $17,
           $18, $19, $20
         )
         ON CONFLICT (user_id) DO UPDATE SET
           specialty_tier = EXCLUDED.specialty_tier,
           years_of_experience = EXCLUDED.years_of_experience,
           service_mode = EXCLUDED.service_mode,
           bio = EXCLUDED.bio,
           verification_status = 'APPROVED',
           accepts_home = EXCLUDED.accepts_home,
           accepts_clinic = EXCLUDED.accepts_clinic,
           max_radius_km = EXCLUDED.max_radius_km,
           extra_km_fee_vnd = EXCLUDED.extra_km_fee_vnd,
           buffer_minutes = EXCLUDED.buffer_minutes,
           base_lat = EXCLUDED.base_lat,
           base_lng = EXCLUDED.base_lng,
           base_address = EXCLUDED.base_address,
           clinic_address = EXCLUDED.clinic_address,
           clinic_district = EXCLUDED.clinic_district,
           district = EXCLUDED.district,
           free_travel_radius_km = EXCLUDED.free_travel_radius_km,
           rating_avg = EXCLUDED.rating_avg,
           rating_count = EXCLUDED.rating_count,
           updated_at = now()
         RETURNING id`,
        [
          userId,
          spec.specialtyTier,
          spec.yearsOfExperience,
          spec.serviceMode,
          `SEED-${userId.slice(0, 8).toUpperCase()}`,
          spec.bio,
          spec.acceptsHome,
          spec.acceptsClinic,
          spec.maxRadiusKm,
          spec.extraKmFeeVnd,
          spec.bufferMinutes,
          spec.baseLat,
          spec.baseLng,
          spec.baseAddress,
          spec.clinicAddress,
          spec.acceptsClinic ? spec.district : null,
          spec.district,
          spec.freeTravelRadiusKm,
          spec.ratingAvg,
          spec.ratingCount,
        ],
      );
      const profileId = profileRows[0].id;

      const defaultSpecialtyName = SPECIALTY_NAMES_BY_TIER[spec.specialtyTier][0];
      const specialty = specialtyByName.get(defaultSpecialtyName);
      if (!specialty) {
        throw new Error(`Missing seeded specialty: ${defaultSpecialtyName}`);
      }

      const providerRows: Array<{ id: string }> = await manager.query(
        `INSERT INTO providers ("userId", "displayName", type, operation, version)
         VALUES ($1, $2, 'INDIVIDUAL', 'ACTIVE', 1)
         ON CONFLICT ("userId") DO UPDATE SET
           "displayName" = EXCLUDED."displayName",
           type = 'INDIVIDUAL',
           operation = 'ACTIVE'
         RETURNING id`,
        [userId, spec.fullName],
      );
      const providerId = providerRows[0].id;

      const appRows: Array<{ id: string }> = await manager.query(
        `INSERT INTO provider_applications ("providerId", status, version, requested, approved, required)
         VALUES ($1, 'APPROVED', 1, $2::uuid[], $2::uuid[], '{}')
         ON CONFLICT ("providerId") DO UPDATE SET
           status = 'APPROVED',
           requested = EXCLUDED.requested,
           approved = EXCLUDED.approved,
           required = '{}'
         RETURNING id`,
        [providerId, [specialty.id]],
      );
      const applicationId = appRows[0].id;

      for (const doc of [
        { kind: 'IDENTITY_FRONT', specialtyId: null as string | null },
        { kind: 'IDENTITY_BACK', specialtyId: null as string | null },
        ...(specialty.requiresCertificate
          ? [{ kind: 'CERTIFICATE', specialtyId: specialty.id }]
          : []),
      ]) {
        const existingDoc: Array<{ id: string }> = await manager.query(
          `SELECT id FROM provider_documents
           WHERE "applicationId" = $1
             AND kind = $2
             AND COALESCE("specialtyId"::text, '') = COALESCE($3::text, '')
             AND status <> 'REPLACED'
           LIMIT 1`,
          [applicationId, doc.kind, doc.specialtyId],
        );
        if (existingDoc[0]?.id) {
          await manager.query(
            `UPDATE provider_documents
             SET status = 'APPROVED', "expiresAt" = NULL
             WHERE id = $1`,
            [existingDoc[0].id],
          );
        } else {
          await manager.query(
            `INSERT INTO provider_documents ("applicationId", kind, status, mime, content, "specialtyId", "expiresAt")
             VALUES ($1, $2, 'APPROVED', 'image/png', $3, $4, NULL)`,
            [applicationId, doc.kind, SEED_PLACEHOLDER_PNG, doc.specialtyId],
          );
        }
      }

      await manager.query(
        `DELETE FROM expert_credentials WHERE expert_profile_id = $1`,
        [profileId],
      );
      for (const title of spec.credentials) {
        await manager.query(
          `INSERT INTO expert_credentials (expert_profile_id, title) VALUES ($1, $2)`,
          [profileId, title],
        );
      }

      for (const pkg of spec.packages) {
        const existingPkg: Array<{ id: string }> = await manager.query(
          `SELECT id FROM expert_service_packages WHERE user_id = $1 AND name = $2 LIMIT 1`,
          [userId, pkg.name],
        );
        if (existingPkg[0]?.id) {
          await manager.query(
            `UPDATE expert_service_packages SET
               description = $1,
               specialty_tier = $2,
               duration_minutes = $3,
               clinic_price_vnd = $4,
               home_price_vnd = $5,
               is_active = true,
               updated_at = now()
             WHERE id = $6`,
            [
              pkg.description,
              spec.specialtyTier,
              pkg.durationMinutes,
              pkg.clinicPriceVnd,
              pkg.homePriceVnd,
              existingPkg[0].id,
            ],
          );
        } else {
          await manager.query(
            `INSERT INTO expert_service_packages (
               user_id, name, description, specialty_tier,
               duration_minutes, clinic_price_vnd, home_price_vnd, is_active
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
            [
              userId,
              pkg.name,
              pkg.description,
              spec.specialtyTier,
              pkg.durationMinutes,
              pkg.clinicPriceVnd,
              pkg.homePriceVnd,
            ],
          );
        }
      }

      for (let day = 0; day <= 6; day++) {
        await manager.query(
          `INSERT INTO expert_availabilities (
             user_id, day_of_week, enabled, start_time, end_time, service_mode
           ) VALUES ($1, $2, $3, '08:00', '18:30', $4)
           ON CONFLICT (user_id, day_of_week) DO UPDATE SET
             enabled = EXCLUDED.enabled,
             start_time = EXCLUDED.start_time,
             end_time = EXCLUDED.end_time,
             service_mode = EXCLUDED.service_mode,
             updated_at = now()`,
          [userId, day, day !== 0, spec.serviceMode],
        );
      }
    }
  });
}

async function runCliSeed() {
  const { config } = await import('dotenv');
  config();
  const { default: dataSource } = await import('./data-source.js');
  await dataSource.initialize();
  try {
    await seedExperts(dataSource);
    console.log(`Seeded ${SEED_EXPERTS.length} APPROVED Da Nang experts.`);
  } finally {
    await dataSource.destroy();
  }
}

const isEntrypoint =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1];
if (isEntrypoint) {
  await runCliSeed();
}
