# 01 — Đặc tả API Contracts & Shared Types (`@app/shared`)

> **Global prefix:** `/api/v1` (theo `apps/api/src/main.ts`)
> **Auth mặc định:** Toàn bộ endpoint qua global `AuthGuard`; route public phải gắn `@Public()`.
> **CSRF & CORS (Web):** Các request `POST/PUT/PATCH/DELETE` dùng cookie phải gửi header `x-csrf: 1` và `credentials: 'include'`; Mobile native gửi `Authorization: Bearer <token>` hoặc `x-client-platform: mobile` + `x-csrf: 1`.
> **Validation:** `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
> **Response convention:** Tuân thủ cấu trúc `ApiResponse<T>` / `PaginatedResponse<T>` hiện có trong `packages/shared/src/index.ts`.

---

## 1. Bảng tổng hợp Endpoints (T-07 → T-13)

| Task | Method & Path | Auth | Rate limit | Mô tả |
|---|---|---|---|---|
| **T-07** | `GET /api/v1/experts` | `@Public()` | 60 req/min/IP | Tìm kiếm, lọc chuyên gia `APPROVED` theo hình thức, chuyên môn, giới tính, giá, bán kính |
| **T-08** | `GET /api/v1/experts/places/autocomplete` | `@Public()` | 30 req/min/IP | Proxy gợi ý địa chỉ server-side (chống CORS & không lộ API key). Chuỗi provider mặc định (`PLACES_PROVIDER=auto`): **Goong Maps V2** (`GOONG_API_KEY`) → **Google Places** (`GOOGLE_MAPS_API_KEY`) → **Photon OSM** miễn phí không cần key (bias Đà Nẵng, bbox VN, cache in-memory) → `FALLBACK` khi lỗi mạng hoặc `PLACES_PROVIDER=off` |
| **T-08** | `GET /api/v1/experts/places/details` | `@Public()` | 30 req/min/IP | Proxy chi tiết địa chỉ trả `{ placeId, label, district, lat, lng }` theo chuỗi `GOONG` → `GOOGLE_PLACES` → cache `PHOTON_OSM` (`503 PLACES_NOT_CONFIGURED` nếu `PLACES_PROVIDER=off`, `400 PLACE_DETAILS_UNAVAILABLE` nếu thiếu tọa độ/cache) |
| **T-09** | `GET /api/v1/experts/:id` | `@Public()` | 60 req/min/IP | Chi tiết hồ sơ chuyên gia, bằng cấp xác thực, gói dịch vụ (tách Tại nhà / Tại phòng), rating |
| **T-09** | `GET /api/v1/experts/:id/reviews` | `@Public()` | 60 req/min/IP | Danh sách đánh giá sao phân trang của chuyên gia |
| **T-09** | `GET /api/v1/experts/:id/availability-slots` | `@Public()` | 60 req/min/IP | Khung giờ trống theo ngày & hình thức *(tích hợp thuật toán T-14)* |
| **T-11** | `POST /api/v1/pricing/quote` | `@Public()` *(khuyến nghị giới hạn chặt)* | 20 req/min/IP | Tính giá chính xác: `servicePrice + travelFee - discount = totalAmount & depositRequired` |
| **T-10** | `POST /api/v1/health-screenings` | Auth (`CLIENT`) | 20 req/min/User | Lưu phiếu sàng lọc y tế 30s & kiểm tra quy tắc khóa gói cờ đỏ (hoặc gửi kèm khi tạo booking) |
| **T-12** | `POST /api/v1/bookings` *(Boundary T-15/T-16)* | Auth (`CLIENT`) | 10 req/min/User | Xác nhận đặt lịch (gắn `healthScreeningId`, Redis lock 10p của T-15, trả `bookingCode` cho VietQR T-16) |
| **T-13** | `GET /api/v1/bookings/me` | Auth (`CLIENT`) | 30 req/min/User | Danh sách lịch sử & lịch hẹn sắp tới của khách (lọc theo tab/trạng thái) |
| **T-13** | `GET /api/v1/bookings/:id` | Auth (Owner) | 30 req/min/User | Chi tiết đơn hẹn của khách (bao gồm snapshot screening, breakdown giá, trạng thái) |
| **T-13** | `GET /api/v1/bookings/:id/session-note` | Auth (Owner) | 30 req/min/User | Đọc SOAP Note sau buổi tập *(dữ liệu do T-29 tạo)* |
| **T-13** | `POST /api/v1/bookings/:id/review` | Auth (Owner) | 10 req/min/User | Gửi đánh giá 1–5 sao + nhận xét (1 lần duy nhất cho đơn `COMPLETED`) |

> **Lưu ý về `:id` của chuyên gia:** Thống nhất dùng `expert_profiles.id` (UUID) ở route public `/experts/:id` để không lộ `users.id` nếu không cần thiết.

---

## 2. Chi tiết Request / Response Contracts

### 2.1. `GET /api/v1/experts` (T-07)

**Query Parameters (`SearchExpertsQueryDto`):**
| Param | Type | Bắt buộc | Validation & Default |
|---|---|---|---|
| `serviceMode` | `'HOME' \| 'CLINIC'` | Có | Nếu `HOME`, bắt buộc có `lat` và `lng` |
| `specialtyTier` | `'STRETCHING' \| 'PHYSIOTHERAPY'` | Không | Lọc theo tầng chuyên môn |
| `gender` | `'MALE' \| 'FEMALE' \| 'OTHER'` | Không | Lọc theo giới tính chuyên gia (`users.gender`) |
| `minPrice` | `integer` | Không | `>= 0` (VND) |
| `maxPrice` | `integer` | Không | `>= minPrice` (VND) |
| `lat` | `number` | Khi `HOME` | `-90 <= lat <= 90` |
| `lng` | `number` | Khi `HOME` | `-180 <= lng <= 180` |
| `district` | `string` | Không | Lọc theo quận/huyện (fallback khi `CLINIC` hoặc chưa cấp GPS) |
| `q` | `string` | Không | Tìm theo tên / mô tả ngắn (max 80 ký tự, sanitize wildcard LIKE `%`/`_`) |
| `sortBy` | `'DISTANCE' \| 'PRICE_ASC' \| 'PRICE_DESC' \| 'RATING_DESC'` | Không | Default: `DISTANCE` (nếu có tọa độ) hoặc `RATING_DESC` |
| `page` | `integer` | Không | `>= 1`, default `1` |
| `limit` | `integer` | Không | `1..50`, default `12` |

**Response `200 OK`:**
```json
{
  "items": [
    {
      "id": "uuid-expert-profile",
      "displayName": "BS. Nguyễn Minh Khoa",
      "avatarUrl": "https://.../avatar.jpg",
      "gender": "MALE",
      "specialtyTier": "PHYSIOTHERAPY",
      "yearsOfExperience": 6,
      "bio": "Phục hồi cột sống & chấn thương thể thao",
      "district": "Quận Hải Châu, Đà Nẵng",
      "acceptsHome": true,
      "acceptsClinic": true,
      "maxRadiusKm": 10,
      "ratingAvg": 4.9,
      "ratingCount": 42,
      "verifiedBadge": true,
      "minPriceVnd": 350000,
      "distanceKm": 3.4,
      "distanceSource": "HAVERSINE",
      "estimatedTravelFeeVnd": 6000
    }
  ],
  "total": 18,
  "page": 1,
  "limit": 12
}
```
> **Ghi chú:** Tuyệt đối chỉ trả chuyên gia có `verification_status = 'APPROVED'`, `users.status = 'ACTIVE'`, và có ít nhất 1 gói dịch vụ `is_active = true` phù hợp với `serviceMode` đang lọc (`home_price_vnd IS NOT NULL` khi `HOME`, `clinic_price_vnd IS NOT NULL` khi `CLINIC`).
> - Trường `district` trong response phụ thuộc vào `serviceMode`: khi `serviceMode = 'CLINIC'` trả `ep.clinic_district` (không bao giờ suy diễn từ `district` xuất phát tại nhà); khi `serviceMode = 'HOME'` trả `COALESCE(ep.district, u.district)`.

---

### 2.2. `GET /api/v1/experts/:id` (T-09)

**Query Parameters (tuỳ chọn):** `lat`, `lng` (để hiển thị khoảng cách dự kiến đến khách).

**Response `200 OK`:**
```json
{
  "id": "uuid-expert-profile",
  "displayName": "BS. Nguyễn Minh Khoa",
  "avatarUrl": "https://.../avatar.jpg",
  "gender": "MALE",
  "specialtyTier": "PHYSIOTHERAPY",
  "yearsOfExperience": 6,
  "bio": "...",
  "district": "Quận Hải Châu, Đà Nẵng",
  "clinicAddress": "123 Nguyễn Văn Linh, Hải Châu, Đà Nẵng",
  "clinicDistrict": "Quận Hải Châu, Đà Nẵng",
  "acceptsHome": true,
  "acceptsClinic": true,
  "maxRadiusKm": 10,
  "freeTravelRadiusKm": 3,
  "extraKmFeeVnd": 15000,
  "bufferMinutes": 15,
  "ratingAvg": 4.9,
  "ratingCount": 42,
  "verifiedBadge": true,
  "distanceKm": 3.4,
  "withinServiceRadius": true,
  "estimatedTravelFeeVnd": 6000,
  "credentials": [
    {
      "id": "uuid-credential",
      "title": "Chứng chỉ hành nghề Vật lý trị liệu",
      "verified": true
    }
  ],
  "homePackages": [
    {
      "id": "uuid-pkg-1",
      "name": "Trị liệu cột sống thắt lưng",
      "description": "...",
      "specialtyTier": "PHYSIOTHERAPY",
      "durationMinutes": 60,
      "priceVnd": 400000
    }
  ],
  "clinicPackages": [
    {
      "id": "uuid-pkg-1",
      "name": "Trị liệu cột sống thắt lưng",
      "description": "...",
      "specialtyTier": "PHYSIOTHERAPY",
      "durationMinutes": 60,
      "priceVnd": 350000
    }
  ],
  "weeklySchedule": [
    {
      "dayOfWeek": 1,
      "enabled": true,
      "startTime": "08:00",
      "endTime": "17:30",
      "serviceMode": "BOTH"
    }
  ]
}
```
> **Ghi chú:**
> - `withinServiceRadius` được tính phía server từ `rawDistanceKm <= maxRadiusKm` (`null` nếu chưa truyền tọa độ hoặc chuyên gia không nhận `HOME`) để đồng bộ tuyệt đối giữa `GET /experts` và `GET /experts/:id`.
> - `estimatedTravelFeeVnd` được tính hoàn toàn phía server từ `distanceKm` (đã làm tròn 1 chữ số thập phân) để đồng bộ tuyệt đối giữa `GET /experts` và `GET /experts/:id` (ADR-004). Trả `0` nếu chuyên gia chỉ nhận `CLINIC`, trả `null` nếu chuyên gia nhận `HOME` nhưng chưa truyền tọa độ.
> - Hai trường `intensityLevel` và `requiresRedFlagClear` trên gói dịch vụ sẽ được bổ sung ở Migration 2 / **T-10** sau khi chốt tên cột theo **ADR-005**.
> - **Bảo mật:** `clinicAddress` và `clinicDistrict` chỉ trả khi `acceptsClinic = true` (không bao giờ suy diễn `clinicDistrict` từ `district` xuất phát tại nhà). Không bao giờ trả `base_address` nhà riêng của KTV nếu chỉ nhận `HOME`. `credentials` chỉ trả tên chuyên môn đã được admin duyệt & còn hạn, không trả `fileKey`, ảnh CCCD hay tiêu đề tự khai.

---

### 2.3. `GET /api/v1/experts/:id/availability-slots` (T-09 ↔ Boundary T-14)

**Query Parameters:**
- `date`: `YYYY-MM-DD` (bắt buộc, không nhận ngày quá khứ theo múi giờ `Asia/Ho_Chi_Minh`)
- `serviceMode`: `'HOME' | 'CLINIC'` (bắt buộc)
- `packageId`: `uuid` (bắt buộc, để biết `durationMinutes`)

**Response `200 OK`:**
```json
{
  "expertId": "uuid-expert-profile",
  "date": "2026-12-28",
  "serviceMode": "HOME",
  "durationMinutes": 60,
  "bufferMinutes": 45,
  "slotSource": "REAL_SCHEDULE",
  "slots": [
    { "startTime": "09:00", "endTime": "10:00", "available": true },
    { "startTime": "10:30", "endTime": "11:30", "available": false, "reason": "BOOKED" }
  ]
}
```
> **Boundary với T-14:** Giai đoạn T-09 sẽ định nghĩa interface `AvailabilitySlotProvider`. Khi T-14 chưa merge, sinh slot từ `expert_availabilities` (loại bỏ giờ đã qua) và gắn `slotSource: 'SCHEDULE_ONLY'`. Khi T-14 hoàn tất, hoán đổi provider để trừ các đơn `bookings` + `travel_buffer_minutes` (45p HOME / 15p CLINIC) và Redis locks của T-15.

---

### 2.4. `POST /api/v1/pricing/quote` (T-11)

**Request Body (`PricingQuoteDto`):**
```json
{
  "expertId": "uuid-expert-profile",
  "packageId": "uuid-pkg-1",
  "serviceMode": "HOME",
  "clientLat": 16.0544,
  "clientLng": 108.2022,
  "voucherCode": "WELCOME50"
}
```
*(Nếu `serviceMode = 'CLINIC'`, bỏ qua `clientLat`/`clientLng` và `travelFeeVnd = 0`.)*

**Response `200 OK`:**
```json
{
  "expertId": "uuid-expert-profile",
  "packageId": "uuid-pkg-1",
  "serviceMode": "HOME",
  "currency": "VND",
  "servicePriceVnd": 400000,
  "distanceKm": 5.2,
  "distanceSource": "GOOGLE_DISTANCE_MATRIX",
  "freeRadiusKm": 3,
  "billableKm": 2.2,
  "extraKmFeeVnd": 15000,
  "travelFeeVnd": 33000,
  "discountVnd": 0,
  "totalAmountVnd": 433000,
  "depositRatePercent": 30,
  "depositRequiredVnd": 130000,
  "remainingAmountVnd": 303000,
  "cancellationFreeHours": 4,
  "quotedAt": "2026-12-26T09:00:00.000Z",
  "expiresAt": "2026-12-26T09:05:00.000Z"
}
```

---

### 2.5. `POST /api/v1/health-screenings` (T-10)

**Request Body (`CreateHealthScreeningDto`):**
```json
{
  "packageId": "uuid-pkg-1",
  "painAreas": ["NECK_SHOULDER", "LOWER_BACK"],
  "painScore": 6,
  "redFlags": {
    "severeNumbnessOrWeakness": false,
    "recentTraumaOrFracture": false,
    "feverOrInfection": false,
    "uncontrolledBloodPressure": false,
    "pregnancy": false,
    "bowelOrBladderLoss": false,
    "bloodClotOrAnticoagulants": false
  },
  "medicalNotes": "Đau âm ỉ khi ngồi lâu 2 tuần nay"
}
```

**Response `201 Created`:**
```json
{
  "id": "uuid-screening",
  "painAreas": ["NECK_SHOULDER", "LOWER_BACK"],
  "painScore": 6,
  "hasRedFlag": false,
  "blockedHighIntensity": false,
  "recommendedAction": "PROCEED",
  "createdAt": "2026-12-28T10:00:00.000Z"
}
```
> Nếu `hasRedFlag === true` và `packageId` có `requiresRedFlagClear === true`, API trả `422 Unprocessable Entity` với `code: 'RED_FLAG_BLOCKS_PACKAGE'`.

---

### 2.6. `GET /api/v1/bookings/me`, `GET /api/v1/bookings/:id`, `GET /api/v1/bookings/:id/session-note`, `POST /api/v1/bookings/:id/review` (T-13)

- **`GET /api/v1/bookings/me?scope=UPCOMING|PAST|CANCELLED&page=1&limit=10`**: Trả `PaginatedResponse<ClientBookingSummary>`.
- **`GET /api/v1/bookings/:id`**: Trả `ClientBookingDetail` (có `expert`, `package`, `pricingSnapshot`, `healthScreening`, `status`, `hasSessionNote`, `review`, `cancellationPolicySnapshot`).
- **`GET /api/v1/bookings/:id/session-note`**: Trả `SessionNoteView`:
  ```json
  {
    "id": "uuid-note",
    "bookingId": "uuid-booking",
    "assessment": "Căng cơ thang trên hai bên, hạn chế xoay cổ phải 15 độ",
    "techniquesPerformed": "Giải phóng điểm kích hoạt, kéo giãn nhẹ cột sống cổ",
    "homeExercises": "Chin tuck 3x10 lần/ngày, kéo giãn cơ thang trên 30s x 3 hiệp",
    "createdAt": "2027-01-11T11:30:00.000Z"
  }
  ```
- **`POST /api/v1/bookings/:id/review`**:
  - Body: `{ rating: 1..5 (integer), comment?: string (max 1000 chars), tags?: string[] }`.
  - Preconditions: `booking.clientUserId === req.principal.id`, `booking.status === 'COMPLETED'`, chưa từng đánh giá (`UNIQUE (booking_id)`).
  - Side effect (DB transaction): insert `booking_reviews` + cập nhật `rating_avg`, `rating_count` trên `expert_profiles`.

---

## 3. Bảng mã lỗi chuẩn (Error Contract)

| HTTP | Error Code | Tình huống |
|---|---|---|
| `400` | `COORDINATES_REQUIRED_FOR_HOME` | Tìm kiếm/tính giá `HOME` thiếu `lat` hoặc `lng` |
| `400` | `INVALID_PRICE_RANGE` | Khoảng giá lọc không hợp lệ (`minPrice > maxPrice`) |
| `400` | `INVALID_DATE` | Định dạng hoặc ngày lịch không hợp lệ (ví dụ `2026-02-31`) |
| `400` | `INVALID_DATE_PAST` | Yêu cầu slot trống cho ngày trong quá khứ |
| `400` | `SERVICE_MODE_NOT_SUPPORTED` | Chuyên gia không hỗ trợ hình thức `HOME` / `CLINIC` đang yêu cầu |
| `400` | `OUT_OF_SERVICE_RADIUS` | Khách nằm ngoài `max_radius_km` của chuyên gia |
| `404` | `EXPERT_NOT_FOUND` | Không tồn tại hoặc chuyên gia chưa `APPROVED` |
| `404` | `PACKAGE_NOT_FOUND` | Gói dịch vụ không tồn tại hoặc `is_active = false` / không hỗ trợ mode |
| `409` | `REVIEW_ALREADY_SUBMITTED` | Đơn đã được đánh giá trước đó |
| `409` | `SLOT_UNAVAILABLE` | Khung giờ vừa bị đặt/khóa bởi Redis lock (boundary T-15) |
| `422` | `RED_FLAG_BLOCKS_PACKAGE` | Phiếu sàng lọc dính cờ đỏ nhưng chọn gói "Nắn chỉnh mạnh" |
| `422` | `BOOKING_NOT_COMPLETED` | Gửi review hoặc đọc SOAP Note khi đơn chưa `COMPLETED` |
| `422` | `HEALTH_SCREENING_REQUIRED` | Tạo booking nhưng thiếu phiếu sàng lọc y tế hợp lệ |
| `429` | `TOO_MANY_REQUESTS` | Vượt quá rate limit |

---

## 4. Kế hoạch bổ sung types vào `packages/shared/src/index.ts`

Mọi interface dưới đây sẽ đặt ở `packages/shared/src/` (không duplicate ở `api`, `web`, `mobile`):
- `DistanceSource`, `PackageIntensityLevel`, `PainArea`, `RedFlagKey`, `BookingStatus`
- `PublicExpertSummary`, `PublicExpertDetail`, `PublicServicePackage`, `AvailabilitySlotItem`, `AvailabilitySlotsResponse`
- `PricingQuoteRequest`, `PricingQuoteResponse`
- `HealthScreeningInput`, `HealthScreeningResult`
- `ClientBookingSummary`, `ClientBookingDetail`, `SessionNoteView`, `CreateReviewRequest`, `BookingReviewView`

*(Sau khi cập nhật `packages/shared/src/`, bắt buộc chạy `npm run build:shared`.)*
