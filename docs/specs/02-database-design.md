# 02 — Thiết kế Database & Migrations (PostgreSQL)

> **Quy tắc bắt buộc (từ `AGENTS.md`):** `synchronize: false`. Mọi thay đổi schema phải tạo file migration TypeORM tại `apps/api/src/database/migrations/` và có đầy đủ hàm `up()` và `down()` có thể rollback an toàn.
> **Naming convention hiện có:** Timestamp nối tiếp sau `1797600000005-ServicePackageMinPrice10k.ts`.

---

## 1. ERD tổng quan các bảng liên quan (T-07 → T-13)

```mermaid
erDiagram
    users ||--o| expert_profiles : "has profile"
    users ||--o{ expert_service_packages : "owns"
    users ||--o{ expert_availabilities : "configures"
    expert_profiles ||--o{ expert_credentials : "has"
    users ||--o{ bookings : "books as client"
    expert_profiles ||--o{ bookings : "serves as expert"
    expert_service_packages ||--o{ bookings : "selected in"
    bookings ||--o| health_screenings : "requires"
    bookings ||--o| session_notes : "produces (T-29)"
    bookings ||--o| booking_reviews : "rated by (T-13)"
```

---

## 2. Migration 1 — Bổ sung cột cho Discovery, Geo, Rating & Red-Flag

**File đề xuất:** `1797700000001-ExpertDiscoveryFields.ts` *(đã triển khai cho `expert_profiles`, indexes)* + `1797700000002-ExpertClinicDistrict.ts` *(đã triển khai `clinic_district`)* + `1797700000003-HealthScreeningsAndPackageIntensity.ts` *(dự kiến T-10)*.

### 2.1. Mở rộng bảng `expert_profiles`
| Cột mới | Kiểu dữ liệu | Nullable / Default | Mục đích |
|---|---|---|---|
| `base_lat` | `double precision` | `NULL` (check `-90..90`) | Vĩ độ điểm xuất phát (phòng khám / khu vực gốc) |
| `base_lng` | `double precision` | `NULL` (check `-180..180`) | Kinh độ điểm xuất phát |
| `base_address` | `text` | `NULL` | Địa chỉ gốc (private nếu chỉ nhận `HOME`) |
| `clinic_address` | `text` | `NULL` | Địa chỉ phòng khám công khai (khi `accepts_clinic = true`) |
| `district` | `varchar(120)` | `NULL` | Quận/huyện xuất phát phục vụ tại nhà (hiển thị công khai) |
| `clinic_district` | `varchar(120)` | `NULL` | Quận/huyện phòng khám độc lập (không suy diễn từ `district`) |
| `free_travel_radius_km` | `integer` | `NOT NULL DEFAULT 3` (check `0..50`) | Số km miễn phí di chuyển đầu tiên cho T-11 |
| `rating_avg` | `numeric(3,2)` | `NOT NULL DEFAULT 0` (check `0..5`) | Điểm đánh giá trung bình đã denormalize |
| `rating_count` | `integer` | `NOT NULL DEFAULT 0` (check `>= 0`) | Tổng số lượt đánh giá |

> **Giữ nguyên tên cột cũ:** `max_radius_km`, `extra_km_fee_vnd`, `buffer_minutes`, `accepts_home`, `accepts_clinic`, `specialty_tier`, `verification_status` để đảm bảo 100% tương thích ngược với code Profile/Availability/Mobile hiện có.

**Indexes mới:**
- `idx_expert_profiles_discovery`: `(verification_status, accepts_home, accepts_clinic, specialty_tier)` — tối ưu filter T-07.
- `idx_expert_profiles_geo`: `(base_lat, base_lng) WHERE verification_status = 'APPROVED' AND base_lat IS NOT NULL AND base_lng IS NOT NULL` — partial index cho bounding-box query T-07.

### 2.2. Mở rộng bảng `expert_service_packages`
| Cột mới | Kiểu dữ liệu | Nullable / Default | Mục đích |
|---|---|---|---|
| `intensity_level` | `varchar(24)` | `NOT NULL DEFAULT 'STANDARD'` (`CHECK IN ('GENTLE','STANDARD','HIGH_MANIPULATION')`) | Phân loại mức độ tác động cho T-10 |
| `requires_red_flag_clear` | `boolean` | `NOT NULL DEFAULT false` | Nếu `true`, tự động khóa khi phiếu sàng lọc dính cờ đỏ |

**Indexes mới:**
- `idx_service_packages_active_price`: `(user_id, is_active, home_price_vnd, clinic_price_vnd)` — tối ưu tính `minPriceVnd` và lọc giá T-07.

### 2.3. Constraint bổ sung (kiểm chứng tính toàn vẹn)
- `CHECK ((base_lat IS NULL AND base_lng IS NULL) OR (base_lat IS NOT NULL AND base_lng IS NOT NULL))` — không bao giờ có nửa tọa độ.
- `CHECK (free_travel_radius_km <= max_radius_km)` — số km miễn phí không vượt quá bán kính nhận ca.

---

## 3. Migration 2 — Bảng `health_screenings`, `bookings`, `session_notes`, `booking_reviews`

**File đề xuất:** `1797700000004-BookingsScreeningReviews.ts`
*(Phải chốt thiết kế với owner T-02, T-14, T-15, T-16, T-29 trước khi chạy migration để tránh đụng tên bảng/cột!)*

### 3.1. Bảng `bookings` (đối chiếu nhu cầu Module 2 + Module 3/4/5)
```sql
CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code varchar(20) UNIQUE NOT NULL,
  client_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  expert_profile_id uuid NOT NULL REFERENCES expert_profiles(id) ON DELETE RESTRICT,
  service_package_id uuid NOT NULL REFERENCES expert_service_packages(id) ON DELETE RESTRICT,
  service_mode varchar(10) NOT NULL CHECK (service_mode IN ('HOME', 'CLINIC')),
  scheduled_date date NOT NULL,
  start_time varchar(5) NOT NULL,
  end_time varchar(5) NOT NULL,
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 15 AND 240),
  travel_buffer_minutes integer NOT NULL DEFAULT 15 CHECK (travel_buffer_minutes BETWEEN 0 AND 180),
  client_address text,
  client_lat double precision,
  client_lng double precision,
  service_price_vnd integer NOT NULL CHECK (service_price_vnd >= 0),
  distance_km numeric(6,2) NOT NULL DEFAULT 0,
  travel_fee_vnd integer NOT NULL DEFAULT 0 CHECK (travel_fee_vnd >= 0),
  discount_vnd integer NOT NULL DEFAULT 0 CHECK (discount_vnd >= 0),
  total_amount_vnd integer NOT NULL CHECK (total_amount_vnd >= 0),
  deposit_required_vnd integer NOT NULL CHECK (deposit_required_vnd >= 0),
  status varchar(32) NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (
    status IN (
      'PENDING_PAYMENT',
      'CONFIRMED',
      'EXPERT_ON_THE_WAY',
      'IN_PROGRESS',
      'COMPLETED',
      'CANCELLED',
      'EXPIRED'
    )
  ),
  cancellation_free_hours integer NOT NULL DEFAULT 4,
  package_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  payment_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (total_amount_vnd = GREATEST(0, service_price_vnd + travel_fee_vnd - discount_vnd)),
  CHECK (deposit_required_vnd <= total_amount_vnd)
);
CREATE INDEX idx_bookings_client_history ON bookings (client_user_id, created_at DESC);
CREATE INDEX idx_bookings_expert_date_status ON bookings (expert_profile_id, scheduled_date, status);
```
> **Ghi chú:** Snapshot `package_snapshot` + các cột giá tại thời điểm đặt lịch đảm bảo khi chuyên gia sửa giá sau này, lịch sử đơn cũ (T-13) không bao giờ bị sai lệch.

### 3.2. Bảng `health_screenings`
```sql
CREATE TABLE health_screenings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  client_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pain_areas jsonb NOT NULL DEFAULT '[]'::jsonb,
  pain_score smallint NOT NULL CHECK (pain_score BETWEEN 1 AND 10),
  medical_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
  has_red_flag boolean NOT NULL DEFAULT false,
  medical_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_health_screenings_client ON health_screenings (client_user_id, created_at DESC);
```
> **Lý do `booking_id` nullable:** Cho phép khách điền phiếu sàng lọc (T-10) *trước khi* bấm xác nhận tạo booking (T-12), sau đó gán `booking_id` trong cùng DB transaction khi tạo booking.

### 3.3. Bảng `session_notes` (Read-only phía T-13, Write phía T-29)
```sql
CREATE TABLE session_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid UNIQUE NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  expert_profile_id uuid NOT NULL REFERENCES expert_profiles(id) ON DELETE RESTRICT,
  assessment text NOT NULL,
  techniques_performed text NOT NULL,
  home_exercises text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

### 3.4. Bảng `booking_reviews` (T-13)
```sql
CREATE TABLE booking_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid UNIQUE NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  client_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  expert_profile_id uuid NOT NULL REFERENCES expert_profiles(id) ON DELETE RESTRICT,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_booking_reviews_expert ON booking_reviews (expert_profile_id, created_at DESC);
```

---

## 4. Seed Data & Chiến lược Rollback

- **Seed script (chỉ chạy ở dev/staging, KHÔNG chạy production):** Tạo 6–8 chuyên gia `APPROVED` tại khu vực Đà Nẵng (Hải Châu, Sơn Trà, Thanh Khê, Ngũ Hành Sơn, Cẩm Lệ) với tọa độ thực, đủ 2 tier `STRETCHING` & `PHYSIOTHERAPY`, cả gói `STANDARD` và `HIGH_MANIPULATION`, lịch làm việc, đánh giá mẫu và 2–3 đơn `COMPLETED` kèm `session_notes` để dev/QA kiểm thử đầy đủ T-07 → T-13.
- **Rollback:** Mỗi `down()` drop indexes/constraints/tables theo đúng thứ tự ngược khóa ngoại (`booking_reviews` → `session_notes` → `health_screenings` → `bookings`).
