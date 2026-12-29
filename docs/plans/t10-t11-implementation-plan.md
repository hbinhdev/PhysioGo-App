# Kế hoạch Triển khai Chi tiết — T-11 & T-10 (Pricing Quote & Health Screening)

> **Phạm vi:** **T-11** (*API Tính giá & Phụ phí di chuyển tự động* — 1.5 MD) và **T-10** (*UI & Logic Phiếu sàng lọc y tế 30 giây* — 2.5 MD)
> **Trạng thái đầu vào:** T-07, T-08 (Places Proxy + Mobile Home/Filter), T-09 (Expert Detail & Availability Slots) đã hoàn tất, pass **115/115 unit tests** & **39/39 live tests**.
> **Ngày lập plan:** 25/12/2026 | **Nền tảng UI:** `apps/mobile` (theo [ADR-002](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/02-adr-t07-t13.md))
> **Tài liệu liên quan:** [API Contracts](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/01-api-contracts.md) · [DB Design](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/02-database-design.md) · [Domain & UI Specs](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/03-domain-rules-and-ui-spec.md) · [ADRs](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/02-adr-t07-t13.md)

---

## 1. Tổng quan, Mục tiêu & Thứ tự triển khai

### 1.1. Thứ tự khuyến nghị: **T-11 trước → T-10 sau**

```mermaid
flowchart LR
    T07["T-07 / T-09\n(Đã xong: Search, Detail, Slots)"]
    T11["T-11: Pricing Quote API\n(0 Migration — 1.5 MD)"]
    T10DB["T-10a: Migration 2\n(Cờ gói mạnh + health_screenings)"]
    T10API["T-10b: Health Screenings API\n(POST / GET anti-IDOR)"]
    T10UI["T-10c: Mobile Screening 30s\n(Khóa gói mạnh + preview giá T-11)"]
    T12["T-12: Booking Summary\n(Sprint tiếp theo)"]

    T07 --> T11
    T07 --> T10DB
    T10DB --> T10API
    T11 --> T10UI
    T10API --> T10UI
    T11 --> T12
    T10UI --> T12
```

- **Vì sao làm T-11 trước:**
  - **Không cần DB migration mới** — tận dụng toàn bộ cột `base_lat`, `base_lng`, `max_radius_km`, `free_travel_radius_km`, `extra_km_fee_vnd` đã có từ [1797700000001-ExpertDiscoveryFields.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/database/migrations/1797700000001-ExpertDiscoveryFields.ts).
  - Mở khóa **live price preview** trên màn hình sàng lọc **T-10** (đặc biệt khi khách bị khóa gói mạnh và chuyển sang gói an toàn thay thế).
  - Dùng chung helper/pattern đa provider đã kiểm chứng ở [places.service.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/modules/experts/places.service.ts) và [geo.util.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/modules/experts/geo.util.ts).
- **Vì sao T-10 tách được khỏi blocker T-02/T-15 (`bookings`):**
  - Bảng `health_screenings` chỉ cần cột `booking_id uuid UNIQUE NULL` (**chưa gắn FK cứng** tới `bookings` ở migration này). Khi migration `bookings` của T-12/T-15 land, chỉ cần bổ sung `ALTER TABLE health_screenings ADD CONSTRAINT fk_health_screenings_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE`.

### 1.2. Đối chiếu trực tiếp từ file Excel WBS (`Ke_Hoach_Chia_Task_Dev_Booking_VLTL_MVP (1).xlsx`)

Đã đọc trực tiếp 3 sheet (`Tong_Quan_Ke_Hoach`, `Chi_Tiet_Task`, `Ke_Hoach_Sprint`) để đảm bảo không sót bất kỳ Acceptance Criteria hay ràng buộc liên task nào:

| Task (Row) | Lịch / Est. / Ưu tiên | Deps | Yêu cầu & Ràng buộc từ Excel | Cách đáp ứng trong plan này |
|---|---|---|---|---|
| **T-11** (Row 15) | 26–27/12/2026 · **1.5 MD** · P0 | T-07 | `service_price + travel_fee (miễn phí X km đầu, tính phí km vượt) - discount = total_amount & deposit_required`; tích hợp Google Distance Matrix API | Module `pricing/` + `DistanceService` đa provider (`GOONG` → `GOOGLE` → `HAVERSINE_FALLBACK`), số nguyên VND |
| **T-10** (Row 14) | 28–30/12/2026 · **2.5 MD** · P0 | T-09 | Form chọn vùng đau (cổ/vai, thắt lưng, gối...), thang đau 1–10, checkbox cảnh báo đỏ; **tự động khóa gói "Nắn chỉnh mạnh"** nếu dính cờ đỏ; **validate bắt buộc điền trước bước thanh toán** | Migration `health_screenings` + `POST/GET /health-screenings` + `HealthScreeningScreen.tsx` + chặn cứng `422` phía server |
| **T-02** (Row 6) | Ràng buộc DB | T-01 | Dùng **UUID** & **JSONB** cho `pain_areas`, `medical_flags` | Khớp đúng tên cột & kiểu (`uuid`, `jsonb`) trong Migration 2 |
| **T-12** (Row 16) | Consumer tiếp theo | T-10, T-11 | Nhận breakdown chi phí, số tiền cọc, điều khoản hủy/đổi lịch & screening trước khi tạo đơn | Output của `POST /pricing/quote` và `POST /health-screenings` khớp trực tiếp contract T-12 |
| **T-18** (Row 22) | Ràng buộc chính sách | T-16 | Hủy trước **4h** hoàn **100% cọc** | Trả `cancellationFreeHours: 4` từ cấu hình trong `PricingQuoteResponse` |
| **T-26** (Row 30) | **Ràng buộc nghiệp vụ gói** | T-02 | **Khóa tạo dịch vụ nắn chỉnh nếu `tier = STRETCHING`** | **Bổ sung chặn cứng `403 Forbidden` trong `ServicesService` (`createPackage`/`updatePackage`) và disable tùy chọn `Nắn chỉnh mạnh` trên `ExpertServicesScreen.tsx` khi `specialtyTier === 'STRETCHING'`** |
| **T-27** (Row 31) | Consumer Partner | T-20 | KTV xem chi tiết **vùng đau / cảnh báo y tế** của khách | Lưu đầy đủ `pain_areas`, `pain_score`, `medical_flags`, `has_red_flag`, `high_pain_alert`, `medical_notes` trên `health_screenings` |
| **T-35** (Row 39) | Cấu hình động | T-02 | Admin cấu hình % hoa hồng, **% cọc tối thiểu (30%)**, **giờ miễn phí hủy (4h)** qua `system_configs`/Redis | Tách method `getPricingPolicy()` trong `PricingService` đọc env mặc định để T-35 thay nguồn DB/Redis tại 1 chỗ duy nhất |

**Ước lượng sau review (không thay đổi WBS):** 4,5–6,5 MD thay vì 4 MD, gồm T-11 (1,5–2), T-10 DB/API (1–1,5), T-10 mobile (1,5–2), tích hợp T-26 và kiểm thử liên luồng (0,5–1). Chưa tính triển khai booking T-12/T-15.

### 1.3. 3 Decision Points (`[ACCEPTED — 26/12/2026]`)

| # | Vấn đề | Quyết định đã chốt | Tác động / Ghi chú |
|---|---|---|---|
| **DP-1** | **Tên cột cờ gói "Nắn chỉnh mạnh"** ([ADR-005](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/02-adr-t07-t13.md)) | **`[ACCEPTED]`** Dùng **cả 2 cột** trên `expert_service_packages`: `intensity_level` (`'GENTLE' \| 'STANDARD' \| 'HIGH_MANIPULATION'`, default `'STANDARD'`) + `requires_red_flag_clear` (`boolean`, default `false`) kèm `CHECK` ràng buộc nhất quán | Báo owner T-26 (CRUD gói dịch vụ) đồng bộ field trên form quản trị |
| **DP-2** | **Xử lý `voucherCode` ở MVP T-11** | **`[ACCEPTED]`** Nếu client gửi `voucherCode` khác rỗng → trả **`400 INVALID_VOUCHER`** (không âm thầm bỏ qua gây hiểu nhầm cho khách); nếu không gửi → `discountVnd = 0` | Mở rộng voucher engine ở sprint sau mà không đổi contract |
| **DP-3** | **Khóa ngoại `health_screenings.booking_id`** | **`[ACCEPTED]`** Giữ `uuid UNIQUE NULL` **không gắn FK** trong Migration 2 để không bị block bởi bảng `bookings` (T-12/T-15); bổ sung FK ở Migration `bookings` | Tránh xung đột migration giữa Module 2 và owner T-02/T-15 |

---

### 1.4. Cần chốt trước khi triển khai

- **DP-4 `[PENDING]` — Chính sách cọc:** Owner T-35 xác nhận 30% là mức sàn (Joi `30..100`) hay chỉ là mặc định (Joi `0..100`). Giữ mặc định 30%; chưa cho phép cấu hình dưới 30% khi chưa có quyết định.
- **Đồng bộ [API Contracts](../specs/01-api-contracts.md) trước khi tích hợp mobile:** §2.4 bỏ `WELCOME50` khỏi ví dụ `200`, thêm ví dụ gửi mã này → `400 INVALID_VOUCHER`. §2.5 bổ sung `expertId`, `serviceMode`, `acknowledgedChecklist: true` bắt buộc, response `201`/`GET` theo §2.2 của plan, lỗi `422` theo §4.2 và route `GET /api/v1/health-screenings/:id` chỉ cho chủ phiếu. Thêm các payload mẫu vào live test để tránh lệch contract.
- **Đồng bộ [Domain Rules](../specs/03-domain-rules-and-ui-spec.md) §2:** phân biệt `haversineKm` chưa làm tròn để xét bán kính với `distanceKm` đường bộ/ước tính để tính phí (§3.5).

## 2. Shared Contracts (`packages/shared/src/index.ts`)

> **Bắt buộc sau khi sửa:** chạy `npm run build:shared` để cập nhật `packages/shared/dist/`.

### 2.1. Mở rộng types cho T-11 (Pricing Quote)

```ts
export type DistanceSource =
  | 'HAVERSINE'
  | 'GOONG_DISTANCE_MATRIX'
  | 'GOOGLE_DISTANCE_MATRIX'
  | 'HAVERSINE_FALLBACK';

export interface PricingQuoteRequest {
  expertId: string;
  packageId: string;
  serviceMode: BookingServiceMode;
  clientLat?: number;
  clientLng?: number;
  voucherCode?: string;
}

export interface PricingQuoteResponse {
  expertId: string;
  packageId: string;
  serviceMode: BookingServiceMode;
  currency: 'VND';
  servicePriceVnd: number;
  distanceKm: number;
  distanceSource: DistanceSource | null;
  freeRadiusKm: number;
  billableKm: number;
  extraKmFeeVnd: number;
  travelFeeVnd: number;
  discountVnd: number;
  totalAmountVnd: number;
  depositRatePercent: number;
  depositRequiredVnd: number;
  remainingAmountVnd: number;
  cancellationFreeHours: number;
  quotedAt: string;
  expiresAt: string;
}
```

### 2.2. Thêm types cho T-10 (Health Screening & Package Intensity)

```ts
export type PackageIntensityLevel =
  | 'GENTLE'
  | 'STANDARD'
  | 'HIGH_MANIPULATION';

export type PainArea =
  | 'NECK_SHOULDER'
  | 'UPPER_BACK'
  | 'LOWER_BACK'
  | 'HIP_PELVIS'
  | 'KNEE'
  | 'ANKLE_FOOT'
  | 'ELBOW_WRIST'
  | 'WHOLE_BODY';

export type RedFlagKey =
  | 'severeNumbnessOrWeakness'
  | 'recentTraumaOrFracture'
  | 'feverOrInfection'
  | 'uncontrolledBloodPressure'
  | 'pregnancy'
  | 'bowelOrBladderLoss'
  | 'bloodClotOrAnticoagulants';

export type RedFlagMap = Record<RedFlagKey, boolean>;

export type ScreeningRecommendedAction = 'PROCEED' | 'CAUTION_HIGH_PAIN';

export interface SafeAlternativePackage {
  id: string;
  name: string;
  durationMinutes: number;
  priceVnd: number;
  intensityLevel: PackageIntensityLevel;
}

export interface CreateHealthScreeningRequest {
  expertId: string;
  packageId: string;
  serviceMode: BookingServiceMode;
  painAreas: PainArea[];
  painScore: number;
  redFlags: RedFlagMap;
  acknowledgedChecklist: true;
  medicalNotes?: string;
}

export interface HealthScreeningResponse {
  id: string;
  expertId: string;
  packageId: string | null;
  serviceMode: BookingServiceMode;
  painAreas: PainArea[];
  painScore: number;
  redFlags: RedFlagMap;
  hasRedFlag: boolean;
  highPainAlert: boolean;
  blockedHighIntensity: boolean;
  recommendedAction: ScreeningRecommendedAction;
  medicalNotes: string | null;
  createdAt: string;
}
```

### 2.3. Mở rộng tương thích ngược trên interfaces gói dịch vụ sẵn có

- `PublicServicePackage`: thêm `intensityLevel?: PackageIntensityLevel; requiresRedFlagClear?: boolean;`
- `ExpertServicePackage`: thêm `intensityLevel?: PackageIntensityLevel; requiresRedFlagClear?: boolean;`
- `CreateServicePackageRequest`: thêm `intensityLevel?: PackageIntensityLevel; requiresRedFlagClear?: boolean;` *(optional để không phá vỡ test/caller hiện có)*.

---

## 3. Thiết kế chi tiết T-11 — API Tính giá & Phụ phí di chuyển tự động

### 3.1. Danh sách file tạo mới & chỉnh sửa

| Thao tác | File path | Vai trò |
|---|---|---|
| **Tạo mới** | `apps/api/src/modules/pricing/pricing.module.ts` | Khai báo `PricingModule` import `TypeOrmModule.forFeature([ExpertProfile, ExpertServicePackageEntity, User])` |
| **Tạo mới** | `apps/api/src/modules/pricing/pricing.controller.ts` | Route `POST /api/v1/pricing/quote` (`@Public()`, `@HttpCode(200)`, `@Throttle(20/60s)`) |
| **Tạo mới** | `apps/api/src/modules/pricing/pricing.service.ts` | Validate eligibility, gọi `DistanceService`, tính giá số nguyên VND theo ADR-004 |
| **Tạo mới** | `apps/api/src/modules/pricing/distance.service.ts` | Proxy Distance Matrix đa provider (`GOONG` → `GOOGLE` → `HAVERSINE_FALLBACK`), cache 3 decimals, timeout 3s |
| **Tạo mới** | `apps/api/src/modules/pricing/dto/pricing-quote.dto.ts` | Validate `expertId`, `packageId` (UUID), `serviceMode`, `clientLat`/`clientLng`, `voucherCode` |
| **Tạo mới** | `apps/api/src/modules/pricing/distance.service.spec.ts` | Unit test cho provider chain, timeout, fallback, cache, tọa độ biên |
| **Tạo mới** | `apps/api/src/modules/pricing/pricing.service.spec.ts` | Unit test cho công thức phí, cọc, làm tròn, out-of-radius, voucher, eligibility |
| **Chỉnh sửa** | [app.module.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/app.module.ts) | Import `PricingModule`, bổ sung Joi env validation cho các biến pricing/distance |

### 3.2. Biến môi trường mới (Joi schema trong `app.module.ts`)

| Biến env | Type / Validation | Default | Mục đích |
|---|---|---|---|
| `DISTANCE_PROVIDER` | `'auto' \| 'goong' \| 'google' \| 'haversine'` | `'auto'` | Chọn provider tính khoảng cách đường bộ |
| `DEFAULT_DEPOSIT_RATE_PERCENT` | integer, giới hạn theo DP-4 | `30` | Dùng cùng quy tắc validation khi T-35 chuyển nguồn cấu hình sang `system_configs` |
| `CANCELLATION_FREE_HOURS` | integer `1..72` | `4` | Số giờ hủy miễn phí trước lịch hẹn |
| `PRICING_QUOTE_TTL_SECONDS` | integer `60..1800` | `300` | Thời hạn hiệu lực báo giá (5 phút) |
| `HAVERSINE_ROAD_FACTOR` | number `1.0..2.0` | `1.3` | Hệ số quy đổi đường chim bay → đường bộ khi fallback |

*(Tái sử dụng `GOONG_API_KEY` và `GOOGLE_MAPS_API_KEY` đã khai báo ở [app.module.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/app.module.ts#L66-L68).)*

> **Điểm tách phụ thuộc cho T-35 (`system_configs` / Redis cache):** Đóng gói việc đọc `DEFAULT_DEPOSIT_RATE_PERCENT` và `CANCELLATION_FREE_HOURS` trong 1 helper method `getPricingPolicy()` của `PricingService`. Khi T-35 hoàn tất bảng `system_configs`, chỉ cần đổi logic bên trong helper này mà không phải sửa controller, DTO hay các service gọi nó.

### 3.3. Cảnh báo quan trọng về CSRF (`AuthGuard`)

> [!WARNING]
> Trong [auth.guard.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/modules/auth/auth.guard.ts#L45-L71), mọi request `POST` **không có Bearer token** đều bị kiểm tra CSRF **trước khi** kiểm tra `@Public()`!
> - **Mobile native (chưa đăng nhập):** bắt buộc gửi `x-csrf: 1` và `x-client-platform: mobile`.
> - **Mobile/Web (đã đăng nhập):** gửi `Authorization: Bearer <token>` (hoặc với Web cookie: gửi `Origin` hợp lệ + `x-csrf: 1`).
> - Live test của T-11 bắt buộc có case kiểm tra cả 2 tình huống (có header → `200`, thiếu header → `403`).

### 3.4. Chiến lược `DistanceService` (đồng bộ với `PlacesService` ở T-08)

1. Chuỗi chọn provider khi `DISTANCE_PROVIDER=auto`:
   - Có `GOONG_API_KEY` → gọi **Goong Distance Matrix V2** (`https://rsapi.goong.io/DistanceMatrix?origins=...&destinations=...&vehicle=bike&api_key=...`) → `distanceSource: 'GOONG_DISTANCE_MATRIX'`.
   - Goong thiếu key hoặc thất bại và còn thời gian → nếu có `GOOGLE_MAPS_API_KEY`, gọi **Google Distance Matrix** (`https://maps.googleapis.com/maps/api/distancematrix/json?origins=...&destinations=...&mode=driving&key=...`) → `distanceSource: 'GOOGLE_DISTANCE_MATRIX'`.
   - Hết provider hoặc hết thời gian → `haversineKm * HAVERSINE_ROAD_FACTOR`, `distanceSource: 'HAVERSINE_FALLBACK'`. Chế độ `goong`/`google` chỉ thử provider được chỉ định rồi fallback; `haversine` dùng luôn công thức trên, không gọi mạng.
2. **Đơn vị & parse response Distance Matrix:** Cả Goong và Google đều trả khoảng cách theo **mét** tại `rows[0].elements[0].distance.value`. Bắt buộc kiểm tra `elements[0].status === 'OK'` và giá trị là số hữu hạn `>= 0`, sau đó **chia `1000`** để quy đổi sang `km`.
3. **Timeout cứng 3000 ms cho cả chuỗi**, kể cả đọc body. Dùng deadline chung và `AbortController`; không cấp lại 3000 ms cho Google. Lỗi mạng, HTTP không thành công, status khác `OK` hoặc payload không hợp lệ → ghi tên provider và loại lỗi (không log URL, key hay tọa độ), tiếp tục theo bước 1.
4. **Cache in-memory:** Chỉ cache kết quả đường bộ hợp lệ theo provider thực tế, key `dist:${provider}:${round3(lat1)}:${round3(lng1)}:${round3(lat2)}:${round3(lng2)}` (~110m), **TTL 6 giờ**, tối đa **1000 entries** (evict oldest như `PlacesService`). Không cache lỗi hay fallback; lần sau có thể dùng lại provider đã phục hồi.
5. **Validate trước khi tính khoảng cách:** Chỉ nhận tọa độ hữu hạn `lat ∈ [-90, 90]`, `lng ∈ [-180, 180]`. Tọa độ HOME của khách ngoài miền → `400`, không gọi provider hay tính fallback. Tọa độ âm trong miền vẫn hợp lệ.

### 3.5. Công thức tính giá chuẩn phía Server (Integer VND — ADR-004)

1. Kiểm tra điều kiện chuyên gia & gói (giống T-07/T-09):
   - `expert_profiles.verification_status = 'APPROVED'` và `users` thỏa `effectiveStatus = ACTIVE` (không tìm thấy → `404 EXPERT_NOT_FOUND`).
   - Chuyên gia hỗ trợ `serviceMode` (`400 SERVICE_MODE_NOT_SUPPORTED`).
   - Gói tồn tại, thuộc `expert.userId`, `is_active = true`, và có giá cho `serviceMode` (`homePriceVnd` hoặc `clinicPriceVnd`) (`404 PACKAGE_NOT_FOUND`).
   - Nếu có `voucherCode` khác rỗng ở MVP → `400 INVALID_VOUCHER` (theo DP-2).
2. Tính khoảng cách & phí di chuyển:
   - **`CLINIC`:** Bỏ qua hoàn toàn `clientLat`/`clientLng` (không reject nếu client gửi kèm hoặc bỏ trống); trả `distanceKm = 0`, `distanceSource = null`, `freeRadiusKm = 0`, `billableKm = 0`, `extraKmFeeVnd = 0`, `travelFeeVnd = 0`.
   - **`HOME`:**
     - Bắt buộc có cả `clientLat` và `clientLng` (`400 COORDINATES_REQUIRED_FOR_HOME`).
     - Chuyên gia phải có đủ `baseLat` và `baseLng` (`400 EXPERT_BASE_LOCATION_MISSING`).
     - Tính `haversineKm = haversineDistanceKm(clientLat, clientLng, baseLat, baseLng)`.
     - **Kiểm tra đủ điều kiện bán kính (quy tắc duy nhất, nhất quán 100% với T-07):** nếu `haversineKm > expert.maxRadiusKm` → **`400 OUT_OF_SERVICE_RADIUS`** *(chặn cả trường hợp biên làm tròn từ T-09, đồng thời tránh chuyên gia hiện ở danh sách T-07 nhưng bị T-11 từ chối vì nhân hệ số đường bộ `1.3`)*.
     - Gọi `distanceService.getRoadDistanceKm(...)` (Goong/Google chia `1000` sang km, hoặc fallback `haversineKm * HAVERSINE_ROAD_FACTOR`) → `roadDistanceKm`.
     - Dùng `roadDistanceKm` để tính phí di chuyển:
       - `distanceKm = roundTo1Decimal(roadDistanceKm)`
       - `billableKm = roundTo1Decimal(Math.max(0, distanceKm - freeRadiusKm))`
       - `travelFeeVnd = billableKm > 0 && extraKmFeeVnd > 0 ? roundToNearest1000(billableKm * extraKmFeeVnd) : 0`
3. Tính tổng & đặt cọc (toàn bộ là số nguyên VND):
   - `discountVnd = 0`
   - `totalAmountVnd = Math.max(0, servicePriceVnd + travelFeeVnd - discountVnd)`
   - `depositRequiredVnd = Math.min(totalAmountVnd, Math.ceil((totalAmountVnd * depositRatePercent) / 100_000) * 1_000)` — làm tròn lên nghìn **một lần**, không làm tròn phần lẻ VND trước đó.
   - `remainingAmountVnd = totalAmountVnd - depositRequiredVnd`
   - `quotedAt = now.toISOString()`, `expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString()`
4. **Bảo vệ PII:** Response chỉ trả ID & con số báo giá; tuyệt đối không trả `baseLat`, `baseLng`, `baseAddress`, `idCardNumber`, `email`, `phone`.

### 3.6. Bảng mã lỗi chuẩn T-11

| HTTP | Error Code | Điều kiện |
|---|---|---|
| `400` | `COORDINATES_REQUIRED_FOR_HOME` | `serviceMode = 'HOME'` thiếu `clientLat` hoặc `clientLng`, hoặc chỉ gửi 1 trong 2 |
| `400` | `EXPERT_BASE_LOCATION_MISSING` | Chuyên gia chưa cấu hình `base_lat`/`base_lng` |
| `400` | `SERVICE_MODE_NOT_SUPPORTED` | Chuyên gia không nhận hình thức đã chọn |
| `400` | `OUT_OF_SERVICE_RADIUS` | Khoảng cách vượt quá `max_radius_km` |
| `400` | `INVALID_VOUCHER` | Gửi mã giảm giá không hợp lệ (MVP) |
| `404` | `EXPERT_NOT_FOUND` | Chuyên gia không tồn tại, chưa `APPROVED`, hoặc đang bị khóa |
| `404` | `PACKAGE_NOT_FOUND` | Gói không tồn tại, thuộc chuyên gia khác, `is_active = false`, hoặc không hỗ trợ mode |
| `429` | `TOO_MANY_REQUESTS` | Vượt 20 req/min/IP |

---

## 4. Thiết kế chi tiết T-10 — Phiếu sàng lọc y tế 30 giây (DB + API + Mobile UI)

### 4.1. Database Migration 2 (`1797700000003-HealthScreeningsAndPackageIntensity.ts`)

Đặt tại `apps/api/src/database/migrations/1797700000003-HealthScreeningsAndPackageIntensity.ts` (giữ `synchronize: false`, đầy đủ `up()` / `down()` idempotent):

```sql
-- UP
ALTER TABLE expert_service_packages
  ADD COLUMN IF NOT EXISTS intensity_level varchar(24) NOT NULL DEFAULT 'STANDARD';
ALTER TABLE expert_service_packages
  ADD COLUMN IF NOT EXISTS requires_red_flag_clear boolean NOT NULL DEFAULT false;

ALTER TABLE expert_service_packages
  DROP CONSTRAINT IF EXISTS chk_service_packages_intensity_level;
ALTER TABLE expert_service_packages
  ADD CONSTRAINT chk_service_packages_intensity_level
  CHECK (intensity_level IN ('GENTLE', 'STANDARD', 'HIGH_MANIPULATION'));

ALTER TABLE expert_service_packages
  DROP CONSTRAINT IF EXISTS chk_service_packages_red_flag_coherence;
ALTER TABLE expert_service_packages
  ADD CONSTRAINT chk_service_packages_red_flag_coherence
  CHECK (intensity_level <> 'HIGH_MANIPULATION' OR requires_red_flag_clear = true);

CREATE TABLE IF NOT EXISTS health_screenings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid UNIQUE NULL,
  client_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expert_profile_id uuid NOT NULL REFERENCES expert_profiles(id) ON DELETE RESTRICT,
  service_package_id uuid NULL REFERENCES expert_service_packages(id) ON DELETE SET NULL,
  service_mode varchar(10) NOT NULL CHECK (service_mode IN ('HOME', 'CLINIC')),
  pain_areas jsonb NOT NULL DEFAULT '[]'::jsonb,
  pain_score smallint NOT NULL CHECK (pain_score BETWEEN 1 AND 10),
  medical_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
  has_red_flag boolean NOT NULL DEFAULT false,
  high_pain_alert boolean NOT NULL DEFAULT false,
  medical_notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_health_screenings_client
  ON health_screenings (client_user_id, created_at DESC);

-- DOWN (thứ tự ngược lại)
DROP INDEX IF EXISTS idx_health_screenings_client;
DROP TABLE IF EXISTS health_screenings;
ALTER TABLE expert_service_packages DROP CONSTRAINT IF EXISTS chk_service_packages_red_flag_coherence;
ALTER TABLE expert_service_packages DROP CONSTRAINT IF EXISTS chk_service_packages_intensity_level;
ALTER TABLE expert_service_packages DROP COLUMN IF EXISTS requires_red_flag_clear;
ALTER TABLE expert_service_packages DROP COLUMN IF EXISTS intensity_level;
```

**Điều kiện mở tính năng trên DB có dữ liệu cũ:** `STANDARD/false` chỉ là mặc định kỹ thuật, không chứng minh gói an toàn. Trước migration, lập danh sách ID gói hiện có và yêu cầu owner T-26 duyệt phân loại từng gói (kể cả gói inactive); không suy đoán từ tên. Tạm dừng ghi gói từ phiên bản cũ trong lúc chuyển đổi. Áp dụng danh sách đã duyệt bằng migration dữ liệu có kiểm soát, đối soát lại ID và cả hai cờ. Nếu còn gói chưa phân loại, sai cờ hoặc xung đột tier, **chưa mở luồng sàng lọc/đặt lịch**. Seed dev không thay thế bước này.

**Cập nhật entity & seed hiện có:**
- [expert-service-package.entity.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/modules/services/entities/expert-service-package.entity.ts): thêm 2 cột `intensityLevel` và `requiresRedFlagClear`.
- [service-package.dto.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/modules/services/dto/service-package.dto.ts) & [services.service.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/modules/services/services.service.ts):
  - Cho phép tùy chọn `intensityLevel` (khi chọn `HIGH_MANIPULATION`, server tự ép `requiresRedFlagClear = true` để thỏa CHECK DB).
  - **Đồng bộ khi hạ mức gói (`updatePackage`):** Nếu `dto.intensityLevel` đổi xuống `'GENTLE'` hoặc `'STANDARD'` và không truyền `dto.requiresRedFlagClear`, server tự reset `requiresRedFlagClear = false`.
  - **An toàn khi xóa gói (`deletePackage`):** `health_screenings.service_package_id` dùng `ON DELETE SET NULL` để không vỡ lỗi 500 khi KTV xóa gói chưa gắn booking; đồng thời bắt mã lỗi PostgreSQL `23503` trả `409 Conflict` (*"Gói dịch vụ đang được sử dụng, vui lòng tắt hoạt động thay vì xóa."*) để phòng sẵn cho FK `bookings` sau này.
  - **Ràng buộc theo Excel T-26:** Nếu `profile.specialtyTier === 'STRETCHING'` mà client gửi `intensityLevel === 'HIGH_MANIPULATION'` (hoặc `requiresRedFlagClear === true`) khi `createPackage` / `updatePackage` → **từ chối `403 Forbidden`** (*"Chuyên gia nhóm Giãn cơ không được phép tạo gói Nắn chỉnh mạnh."*).
- [experts.service.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/modules/experts/experts.service.ts): trả thêm `intensityLevel` và `requiresRedFlagClear` trong `homePackages` / `clinicPackages` ở `GET /experts/:id`.
- [seed-experts.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/database/seed-experts.ts): thêm 1 gói **`Nắn chỉnh cột sống chuyên sâu (Mạnh)`** (`intensity_level: 'HIGH_MANIPULATION'`, `requires_red_flag_clear: true`) cho `BS. Nguyễn Minh Khoa` và đánh dấu các gói giãn cơ thư giãn là `'GENTLE'` để kiểm thử đầy đủ cả 3 mức.

### 4.2. Backend Module (`apps/api/src/modules/health-screenings/`)

| Thao tác | File path | Vai trò |
|---|---|---|
| **Tạo mới** | `entities/health-screening.entity.ts` | TypeORM entity ánh xạ bảng `health_screenings` |
| **Tạo mới** | `dto/create-health-screening.dto.ts` | Validate `painAreas`, `painScore`, `redFlags` (7 booleans tường minh), `acknowledgedChecklist === true`, `medicalNotes` (≤ 500 ký tự) |
| **Tạo mới** | `health-screenings.module.ts` | Đăng ký entity + controller + service |
| **Tạo mới** | `health-screenings.controller.ts` | `POST /api/v1/health-screenings` & `GET /api/v1/health-screenings/:id` (`@Roles(Role.Client)`) |
| **Tạo mới** | `health-screenings.service.ts` | Đánh giá ma trận cờ đỏ, chặn `422` kèm `safeAlternatives`, lưu DB, anti-IDOR |
| **Tạo mới** | `health-screenings.service.spec.ts` | Unit test đủ ma trận an toàn, validate, ownership |
| **Chỉnh sửa** | [app.module.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/app.module.ts) | Import `HealthScreeningsModule` |

#### Điều kiện trước khi đánh giá phiếu

- `POST` giới hạn **20 lần/phút theo ID người dùng đã xác thực**, không dùng riêng IP; vượt ngưỡng trả `429`. Lấy `client_user_id` từ principal, không nhận từ body.
- Áp dụng cùng kiểm tra chuyên gia, mode và gói như §3.5 bước 1 (không xét voucher): xác minh `expertId` là ID hồ sơ, gói thuộc `expert.userId`, active và có giá cho mode đã chọn. Trả cùng lỗi `400`/`404` như T-11, không lưu phiếu nếu sai. Không yêu cầu tọa độ cho endpoint này.
- Bắt buộc ≥ 1 vùng đau hợp lệ không trùng, điểm nguyên 1–10, đủ đúng 7 boolean và `acknowledgedChecklist === true`. Thiếu trường hoặc sai kiểu → `400`, không tự coi cờ thiếu là `false`.

#### Ma trận quyết định an toàn (`health-screenings.service.ts`)

Tính **độc lập** hai cờ `hasRedFlag = Object.values(redFlags).some(Boolean)` và `highPainAlert = painScore >= 9`:

| Điều kiện | HTTP | Response / Side effect |
|---|---|---|
| `hasRedFlag === true` & gói mạnh (`HIGH_MANIPULATION` hoặc `requiresRedFlagClear === true`) | **`422`** | **KHÔNG lưu DB.** Trả `{ code: 'RED_FLAG_BLOCKS_PACKAGE', message, hasRedFlag: true, highPainAlert, blockedPackageId, safeAlternatives: [...] }` (các gói an toàn active cùng chuyên gia & `serviceMode`) |
| `hasRedFlag === false` & `highPainAlert === false` | `201` | Lưu DB (`hasRedFlag: false`, `highPainAlert: false`), trả kèm `redFlags`, `recommendedAction: 'PROCEED'` |
| `hasRedFlag === false` & `highPainAlert === true` (`painScore >= 9`) | `201` | Lưu DB (`hasRedFlag: false`, `highPainAlert: true`), trả kèm `redFlags`, `recommendedAction: 'CAUTION_HIGH_PAIN'` |
| `hasRedFlag === true` & gói an toàn (`GENTLE`/`STANDARD`, `requiresRedFlagClear === false`) | `201` | Lưu DB (`hasRedFlag: true`, `highPainAlert`), trả kèm `redFlags`, `recommendedAction: highPainAlert ? 'CAUTION_HIGH_PAIN' : 'PROCEED'` *(không bao giờ bỏ sót `highPainAlert` khi vừa dính cờ đỏ vừa đau ≥ 9)* |

#### Bảo mật & Quyền truy cập
- Không gắn `@Public()` — bắt buộc đăng nhập qua global `AuthGuard`.
- Chốt `@Roles(Role.Client)` trên `HealthScreeningsController` (đồng bộ với `UsersService.completeProfile`).
- `GET /api/v1/health-screenings/:id`: **lọc cứng** `WHERE id = :id AND client_user_id = :userId` — nếu khác chủ sở hữu trả `404` (chống IDOR và không lộ sự tồn tại hồ sơ y tế người khác), trả đầy đủ `redFlags: RedFlagMap` cho đúng chủ sở hữu / luồng T-12.
- Không ghi log `medicalNotes` hay `medicalFlags` thô ra logger production (dữ liệu sức khỏe nhạy cảm).

#### Contract bắt buộc khi tạo booking (triển khai ở T-12/T-15)

`POST /bookings` bắt buộc có `healthScreeningId`. Trong **cùng transaction** tạo booking:

1. Khóa dòng phiếu theo ID và `client_user_id` của principal; không tìm thấy hoặc khác chủ → `404`. Yêu cầu `booking_id IS NULL` và khớp chính xác `expert_profile_id`, `service_package_id` (không `NULL`), `service_mode` với booking.
2. Đọc lại và khóa gói hiện hành, kiểm tra lại điều kiện §3.5, tính giá phía server và áp dụng ma trận §4.2 với cờ y tế đã lưu. Nếu gói đã đổi thành gói bị khóa → `422 RED_FLAG_BLOCKS_PACKAGE`. Không tin kết quả kiểm tra hoặc giá từ mobile.
3. Tạo booking rồi gắn `booking_id` bằng `UPDATE ... WHERE id = :screeningId AND client_user_id = :userId AND booking_id IS NULL`. Phải cập nhật đúng một dòng; phiếu đã dùng hoặc tranh chấp → `409`, rollback toàn bộ. `UNIQUE(booking_id)` không ngăn ghi đè trên cùng một phiếu.

**Acceptance T-12/T-15:** thử phiếu khác chủ, sai expert/gói/mode, gói bị xóa/tắt/đổi cờ sau screening và hai request đồng thời dùng cùng phiếu. Chỉ một booking được commit khi tranh chấp; lỗi giữa transaction không để lại booking hoặc liên kết dở dang.

### 4.3. Mobile UI (`apps/mobile` — tối ưu 30 giây bằng 1 tay)

| Thao tác | File path | Vai trò |
|---|---|---|
| **Tạo mới** | `apps/mobile/src/services/bookingFlowApi.ts` | Client gọi `POST /pricing/quote` (gắn `x-csrf: 1` + `x-client-platform: mobile`), `POST /health-screenings`, `GET /health-screenings/:id` |
| **Tạo mới** | `apps/mobile/src/constants/screeningOptions.ts` | Danh sách 8 vùng đau (`PAIN_AREA_OPTIONS`), mô tả mức đau 1–10, 7 câu hỏi cờ đỏ (`RED_FLAG_OPTIONS`) bằng tiếng Việt dễ hiểu |
| **Tạo mới** | `apps/mobile/src/screens/HealthScreeningScreen.tsx` | Màn hình sàng lọc y tế 30 giây + preview báo giá live từ T-11 |
| **Chỉnh sửa** | [ExpertDetailScreen.tsx](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/mobile/src/screens/ExpertDetailScreen.tsx) | Gắn badge **`Nắn chỉnh mạnh`** (màu cam/đỏ nhạt) cho gói `requiresRedFlagClear = true`; thay `Alert.alert` bằng callback `onProceedToScreening(draft)` |
| **Chỉnh sửa** | [MainAppShell.tsx](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/mobile/src/screens/MainAppShell.tsx) | Quản lý state `screeningDraft`, điều hướng `ExpertDetailScreen` ↔ `HealthScreeningScreen`, giữ `BackHandler` Android + giữ draft khi guest đi login quay lại |
| **Chỉnh sửa** | [ExpertServicesScreen.tsx](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/mobile/src/screens/ExpertServicesScreen.tsx) | Bổ sung selector mức độ tác động (`Nhẹ nhàng` / `Tiêu chuẩn` / `Nắn chỉnh mạnh`) trong modal tạo/sửa gói; **disable/ẩn `Nắn chỉnh mạnh` nếu `approvedSpecialtyTier === 'STRETCHING'` (khớp T-26)** |

#### Đặc tả UX màn hình `HealthScreeningScreen.tsx`
1. **Header & Progress:** Nút quay lại + tiêu đề *"Sàng lọc an toàn (30s)"* + stepper gọn `Bước 1/2: Sàng lọc → Bước 2/2: Xác nhận`.
2. **Thẻ tóm tắt đặt lịch + Báo giá live (gọi T-11 khi vào màn hình):**
   - Hiển thị chuyên gia, tên gói (kèm badge nếu là `Nắn chỉnh mạnh`), hình thức, ngày/giờ.
   - Hiện giá tạm tính từ `POST /pricing/quote` (`servicePriceVnd` + `travelFeeVnd` → `totalAmountVnd`, cọc dự kiến `depositRequiredVnd`) kèm trạng thái loading/retry nếu lỗi mạng (không chặn điền phiếu).
   - Khi thay đổi expert/gói/mode/tọa độ, bỏ báo giá cũ và gọi lại. Hủy request cũ hoặc đối chiếu phiên bản request trước khi cập nhật giá, lỗi và loading; áp dụng tương tự cho kết quả tra slot khi đổi gói.
   - Khi `expiresAt` đã qua, kể cả khi quay lại từ nền/login, đánh dấu giá hết hạn và lấy lại. Kiểm tra lần nữa trước khi xác nhận; nếu số tiền thay đổi, hiển thị giá mới và yêu cầu xác nhận lại. Lỗi quote vẫn cho điền phiếu nhưng không cho xác nhận bằng giá cũ.
3. **Phần 1 — Vùng đau (multi-select chips, ≥ 1 vùng, `minHeight: 44px`):** 8 chips (`Cổ / Vai gáy`, `Lưng trên`, `Thắt lưng`, `Hông / Xương chậu`, `Khớp gối`, `Cổ chân / Bàn chân`, `Khuỷu tay / Cổ tay`, `Mỏi cơ toàn thân`).
4. **Phần 2 — Mức độ đau (1 → 10):** 10 nút tròn/vuông dễ bấm 1 tay, đổi màu theo ngưỡng: `1–3` xanh lá/teal (nhẹ), `4–6` vàng (vừa), `7–8` cam (nhiều), `9–10` đỏ (dữ dội + hiện banner vàng khuyến nghị thăm khám bác sĩ).
5. **Phần 3 — Checklist 7 cờ đỏ y tế:**
   - Nút nhanh **"Không có dấu hiệu nào ở trên"** để hoàn thành dưới 30 giây.
   - Toggle rõ từng dấu hiệu; khi **bật ≥ 1 cờ đỏ**:
     - Hiện banner đỏ cảnh báo y khoa tức thì (khuyến nghị khám bác sĩ chuyên khoa).
     - Nếu gói đang chọn là `HIGH_MANIPULATION` / `requiresRedFlagClear`: **khóa cứng nút Tiếp tục** và hiện ngay danh sách gói an toàn (`GENTLE`/`STANDARD`) cùng chuyên gia để khách **đổi gói 1 chạm tại chỗ** (tự gọi lại `POST /pricing/quote` cập nhật giá mới). **Nếu gói thay thế có `durationMinutes > selectedPackage.durationMinutes`**, bắt buộc gọi lại `GET /experts/:id/availability-slots` cho ngày đã chọn — nếu khung giờ cũ không còn khả dụng thì khóa CTA, báo rõ lý do và cho khách chọn lại khung giờ (hoặc quay lại `ExpertDetailScreen`).
6. **Phần 4 — Ghi chú thêm (tùy chọn, ≤ 500 ký tự) + Checkbox xác nhận** đã đọc và trả lời trung thực.
7. **Sticky Bottom CTA:** *"Xác nhận sàng lọc & Xem tóm tắt"*. Chỉ bật khi đã chọn ≥ 1 vùng đau, **chủ động chọn điểm đau 1–10** (ban đầu chưa chọn), hoàn tất và xác nhận checklist, gói không bị khóa, slot hợp lệ và có quote đúng lựa chọn còn hạn. Khóa khi đang gửi để tránh submit trùng. Gọi `POST /health-screenings`: `201` → giữ ID phiếu cho T-12 và tạm hiển thị modal tóm tắt kèm giá; `422 RED_FLAG_BLOCKS_PACKAGE` → hiển thị `safeAlternatives` từ server. Cả danh sách tại chỗ và từ API đều phải loại gói có `requiresRedFlagClear === true` dù mức là `GENTLE`/`STANDARD`.

---

## 5. Chiến lược TDD, Kế hoạch Testcase & Verification

### 5.1. Unit Tests (Vitest — viết RED trước, implement GREEN sau)

| File test | Các case bắt buộc |
|---|---|
| `distance.service.spec.ts` | Chọn provider theo `DISTANCE_PROVIDER` & key; kiểm tra `elements[0].status === 'OK'` và đổi mét → km cho cả hai provider; HTTP 429/500, status lỗi hoặc `distance.value` âm/NaN/Infinity → chuyển provider hoặc fallback theo §3.4; cache hit cùng provider khi tọa độ làm tròn 3 chữ số trùng nhau; không lộ key trong response/error/log |
| `pricing.service.spec.ts` | `CLINIC` bỏ qua tọa độ gửi kèm → `travelFee = 0`, `distanceSource = null`; `HOME` trong `freeRadiusKm` → `travelFee = 0`; `HOME` vượt `freeRadiusKm` (VD `5.2km`, free `3km`, `15.000đ/km` → `33.000đ`); làm tròn nghìn VND cho `travelFee` và `depositRequiredVnd` (`ceilToNearest1000`); `deposit <= total` luôn đúng kể cả giá thấp `10.000đ`; kiểm tra bán kính bằng `haversineKm > maxRadiusKm` → `400 OUT_OF_SERVICE_RADIUS` (không bị loại nhầm khi `roadDistanceKm = haversine × 1.3 > maxRadiusKm`); thiếu tọa độ `HOME` → `400`; expert chưa có `baseLat/baseLng` → `400`; `voucherCode` lạ → `400 INVALID_VOUCHER`; expert không duyệt / gói inactive / gói của chuyên gia khác → `404`; **0 rò rỉ PII** |
| `health-screenings.service.spec.ts` | Đủ ma trận an toàn kể cả **giao điểm `hasRedFlag = true` + `painScore >= 9` + gói an toàn → `201` với `highPainAlert: true`, `recommendedAction: 'CAUTION_HIGH_PAIN'`** và trả đầy đủ `redFlags`; có cờ đỏ + gói `HIGH_MANIPULATION` → `422 RED_FLAG_BLOCKS_PACKAGE` kèm `safeAlternatives`; từ chối `painAreas` rỗng / trùng; từ chối `painScore` ngoài `1..10`; từ chối `acknowledgedChecklist !== true`; anti-IDOR `GET /:id` của user khác trả `404` |
| `experts.service.spec.ts` & `services.service.spec.ts` | Cập nhật assert 2 field `intensityLevel` & `requiresRedFlagClear`; ép `requiresRedFlagClear = true` khi nâng lên `HIGH_MANIPULATION`; **tự reset `requiresRedFlagClear = false` khi hạ `HIGH_MANIPULATION → GENTLE/STANDARD` mà không truyền cờ**; bắt mã lỗi `23503` trong `deletePackage` → `409 Conflict`; **chặn `403 Forbidden` khi chuyên gia `STRETCHING` cố tạo/cập nhật gói `HIGH_MANIPULATION` hoặc `requiresRedFlagClear = true` (T-26)** |

**Ca biên bổ sung bắt buộc:**

- Pricing: tổng `10.001`, `100.001`, `433.000` VND ở 30% → cọc lần lượt `4.000`, `31.000`, `130.000` VND; kiểm tra biên cấu hình sau khi chốt DP-4.
- Distance: Goong lỗi sớm → Google thành công; Goong dùng hết 3000 ms → không gọi Google; cả hai lỗi → fallback, lần kế tiếp provider phục hồi phải trả giá đường bộ. Dùng đồng hồ giả để kiểm tra deadline chung. Phân biệt tọa độ âm hợp lệ với giá trị **khoảng cách** âm do provider trả về.

### 5.2. Live Tests trên PostgreSQL thật (`scratch/live-test-t10-t11.mjs`)

**Chỉ chạy trên PostgreSQL test biệt lập, dùng một lần.** Trước khi ghi, xác minh DB đích của API, seed và migration cùng trỏ vào DB test do lần chạy này tạo; không xác minh được thì dừng. Không chạy revert trên DB dev dùng chung, staging hoặc production.

1. **Migration 2 lifecycle:** `migration:run` → `migration:revert` → `migration:run` pass sạch; verify `CHECK` constraints của `expert_service_packages` (`intensity_level` sai giá trị, `HIGH_MANIPULATION` với `requires_red_flag_clear = false`) và `health_screenings` (`pain_score = 0` hoặc `11`). Dùng fixture gói cũ để kiểm tra đối soát: thiếu phân loại phải chặn mở tính năng; gói mạnh sau phân loại phải bị chặn khi có cờ đỏ.
2. **Seed idempotency:** Chạy `seed:experts` 2 lần, kiểm chứng có gói `HIGH_MANIPULATION` của `BS. Nguyễn Minh Khoa` và không bị nhân bản.
3. **T-11 live HTTP (`POST /api/v1/pricing/quote`):**
   - Thiếu CSRF header → `403`; có `x-csrf: 1` + `x-client-platform: mobile` → `200`.
   - `CLINIC` không gửi tọa độ → `200`, `travelFeeVnd = 0`.
   - Cùng payload hợp lệ không gửi voucher → `200`, `discountVnd = 0`; thêm `voucherCode: "WELCOME50"` → `400 INVALID_VOUCHER`.
   - `HOME` trong bán kính (trên/dưới `freeRadiusKm`), vượt `maxRadiusKm` → `400 OUT_OF_SERVICE_RADIUS`, `HOME` thiếu tọa độ → `400`, `HOME` tọa độ `(0, 0)` không bị coerce falsy.
   - `forbidNonWhitelisted` chặn field rác (`priceOverride: 0` → `400`!).
   - Verify `totalAmountVnd === servicePriceVnd + travelFeeVnd - discountVnd` và `depositRequiredVnd + remainingAmountVnd === totalAmountVnd`.
4. **T-10 live HTTP (`POST/GET /api/v1/health-screenings`):**
   - POST không token, thiếu CSRF → `403`; không token, đủ header mobile (không Origin/cookie) → `401`; Bearer `EXPERT` → `403`. GET không token → `401`.
   - POST thiếu `expertId`, `serviceMode`, `acknowledgedChecklist`, thiếu cờ hoặc dùng chuỗi thay boolean → `400`. Gói khác chủ/inactive/không có giá cho mode → `404`; expert không hỗ trợ mode → `400`. Xác minh không tạo phiếu ở các nhánh lỗi.
   - Dùng user riêng: request thứ 21 trong một phút → `429`; user khác cùng IP vẫn gửi được.
   - Role `CLIENT`: không cờ đỏ + gói mạnh → `201`; `painScore = 9` → `201 CAUTION_HIGH_PAIN`; dính cờ đỏ + gói `HIGH_MANIPULATION` → `422 RED_FLAG_BLOCKS_PACKAGE` + trả `safeAlternatives` đúng; đổi sang gói an toàn trong `safeAlternatives` → `201`.
   - Anti-IDOR: user `CLIENT` khác gọi `GET /health-screenings/:id` → `404`.
5. **Cleanup trong `finally`:** Theo dõi ID fixture do lần chạy tạo; chỉ xóa phiếu và user test theo các ID này, kể cả khi assertion lỗi. Không `TRUNCATE` hoặc `DELETE` toàn bảng. Kiểm tra một bản ghi đối chứng ngoài tập ID vẫn còn sau cleanup.

### 5.3. Checklist Mobile (Expo)

- [ ] Guest đăng nhập quay lại đúng draft; Android Back quay về chi tiết. Kiểm tra thao tác một tay và đo thời gian hoàn tất luồng không có cờ đỏ (mục tiêu ≤ 30 giây).
- [ ] Thiếu vùng đau, điểm đau hoặc xác nhận → CTA khóa. Thử điểm 8 → 9, bật/tắt cờ đỏ và chọn “Không có dấu hiệu nào ở trên”.
- [ ] Gói mạnh bị khóa ngay; xử lý cả `422` khi server đã đổi cờ và trường hợp không có gói thay thế. Đổi sang gói dài hơn không vừa slot → phải chọn lại giờ.
- [ ] Đổi nhanh A → B, cho response A về sau B: chỉ hiển thị giá và slot B. Quote lỗi → vẫn điền được, retry không mất dữ liệu.
- [ ] Đưa app xuống nền quá TTL, mở lại và thử xác nhận khi giá thay đổi. Kiểm tra xác nhận lại giá mới, nhấn liên tiếp chỉ gửi một POST và modal `201` hiển thị đúng breakdown.

### 5.4. Lệnh kiểm tra bắt buộc (Definition of Done)

```bash
npm run build       # Build shared, api, web
npm run typecheck   # Typecheck shared & mobile
npm run lint        # Lint api & web (0 errors)
npm run test:api    # Unit tests (Vitest)
```

---

## 6. Rủi ro & Biện pháp giảm thiểu

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
|---|---|---|
| **CSRF 403 khi guest Mobile gọi `POST /pricing/quote`** | Cao | `AuthGuard` chạy CSRF trước `@Public()` — bắt buộc gửi `x-csrf: 1` + `x-client-platform: mobile` trong `bookingFlowApi.ts` và có live test xác nhận |
| **Chuyên gia hiện ở T-07 nhưng bị T-11 báo ngoài bán kính** | Cao | Kiểm tra điều kiện bán kính bằng khoảng cách `haversine` gốc (không nhân hệ số đường bộ `1.3` khi so với `max_radius_km`), vẫn dùng khoảng cách đường bộ để tính phí |
| **Làm tròn tiền cọc vượt quá `totalAmountVnd`** | Trung bình | Luôn `Math.min(totalAmountVnd, ceilToNearest1000(...))` và tính `remainingAmountVnd = totalAmountVnd - depositRequiredVnd` |
| **Khách bypass UI để gửi gói `HIGH_MANIPULATION` khi dính cờ đỏ** | Rất cao | Defense in depth: khóa ở `HealthScreeningScreen` **và** reject cứng `422 RED_FLAG_BLOCKS_PACKAGE` ở `POST /health-screenings` (và sẽ kiểm tra lại ở T-12 `POST /bookings`) |
| **IDOR lộ dữ liệu y tế nhạy cảm (`health_screenings`)** | Rất cao | Luôn lọc `AND client_user_id = :userId`, trả `404` khi không khớp, không log `medicalNotes`/`medicalFlags` |
| **Google/Goong Distance Matrix timeout hoặc hết quota** | Cao | Hard timeout `3000ms`, cache tọa độ làm tròn 3 decimals (TTL 6h), fallback có kiểm soát sang `Haversine × 1.3` |
| **Xung đột schema với `bookings` (T-15)** | Trung bình | Giữ `booking_id uuid UNIQUE NULL` chưa gắn FK trong Migration 2; bổ sung FK khi migration `bookings` merge |
