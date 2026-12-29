# Kế hoạch Triển khai Chuẩn Enterprise — Module 2 (T-07 → T-13)

> **Chủ sở hữu:** Dev phụ trách Module 2 (*Client App — Tìm kiếm, Sàng lọc & Đặt lịch*)
> **Tổng khối lượng:** **7 Tasks = 15.5 Man-days** (Sprint 1: 7.5 MD | Sprint 2: 6.0 MD | Sprint 3: 2.0 MD)
> **Mốc thời gian hiện tại:** 24/12/2026 (đang nằm trong cửa sổ Sprint 1: T-07 `23–25/12`, T-08 `23–26/12`)
> **Tài liệu liên quan:** [API Contracts](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/01-api-contracts.md) · [DB Design](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/02-database-design.md) · [Domain & UI Specs](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/03-domain-rules-and-ui-spec.md) · [ADRs](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/02-adr-t07-t13.md)

---

## 1. Lộ trình theo Phase & Critical Path

```mermaid
flowchart LR
    P0["Phase 0: Alignment & Foundation\n(0.5d — Chốt ADR, Shared Types, Migration 1)"]
    T07["T-07: API Search & Geo\n(2.5d — P0)"]
    T11["T-11: API Pricing Quote\n(1.5d — P0)"]
    T08["T-08: UI Home, Filter & Address\n(3.0d — P0)"]
    T09["T-09: API & UI Expert Detail\n(2.0d — P0)"]
    T10["T-10: UI & API Health Screening\n(2.5d — P0)"]
    T12["T-12: UI Booking Summary\n(2.0d — P0)"]
    P5["Phase 4: Hardening & UAT\n(Regression, Security, Perf)"]
    T13["T-13: UI History, SOAP & Review\n(2.0d — P1, Sprint 3)"]

    P0 --> T07
    T07 --> T08
    T07 --> T09
    T07 --> T11
    T09 --> T10
    T10 --> T12
    T11 --> T12
    T12 --> P5
    P0 -. "Contract T-14/T-15/T-16" .-> T09
    P0 -. "Contract T-29 (SOAP)" .-> T13
    P5 --> T13
```

> **Nguyên tắc Critical Path:** Ưu tiên mở khóa **Phase 0 + T-07** trước tiên vì T-08, T-09 và T-11 đều phụ thuộc trực tiếp vào T-07. **T-11** có thể chạy song song với T-08/T-09 ngay khi T-07 xong phần repo query & Haversine helper.

---

## 2. Phân rã Chi tiết Từng Phase & Task

### Phase 0 — Alignment, Shared Contracts & DB Foundation (Thực hiện ngay: 24/12)
**Mục tiêu:** Khóa sạch mọi blocker & contract để code Sprint 1–2 trôi chảy, không phải đập đi làm lại.

1. Chốt **5 Decision Points** với Tech Lead / Team tại [02-adr-t07-t13.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/02-adr-t07-t13.md):
   - ADR-001: Nguồn chuẩn `expert_profiles` vs `providers`.
   - ADR-002: UI làm trên `apps/web` (PWA Next.js) hay `apps/mobile` (Expo).
   - ADR-003: Key Google Maps API & fallback Haversine trong môi trường dev.
   - ADR-005: Chốt tên cột cờ gói `"Nắn chỉnh mạnh"` (`intensity_level` / `requires_red_flag_clear`) với owner T-26.
   - Chốt contract với owner T-14 (slot trống), T-15/T-16 (tạo đơn & VietQR), T-29 (SOAP Note).
2. Cập nhật `packages/shared/src/index.ts` toàn bộ contract types của T-07 → T-13 → chạy `npm run build:shared`.
3. Tạo **Migration 1** (`1797700000001-ExpertDiscoveryFields.ts`, `1797700000002-ExpertClinicDistrict.ts` — đã triển khai; `1797700000003-HealthScreeningsAndPackageIntensity.ts` dự kiến T-10) + seed dev Đà Nẵng (không chạy prod).
4. Bổ sung biến môi trường mới vào `.env.example` (chỉ sau khi team dọn conflict marker cũ) và validation schema Joi tùy chọn trong `apps/api/src/app.module.ts` (`GOOGLE_MAPS_API_KEY`, `DEFAULT_FREE_KM`, `DEFAULT_DEPOSIT_RATE`, `CANCELLATION_FREE_HOURS`).
5. **Exit Criteria Phase 0:** `migration:run` + `migration:revert` + `migration:run` chạy sạch trên PostgreSQL local; `npm run build:shared` pass.

---

### Phase 1 — Sprint 1 Core: Discovery & Expert Profile (T-07 → T-09 | 7.5 MD)

#### **T-07 — API Tìm kiếm & Lọc chuyên gia theo bán kính (P0 | 2.5 MD | 23–25/12)**
- **Kiến trúc module:** `apps/api/src/modules/experts/` (`experts.module.ts`, `experts.controller.ts`, `experts.service.ts`, `dto/search-experts.dto.ts`, `geo.util.ts`).
- **Hạng mục kỹ thuật:**
  - `GET /api/v1/experts` gắn `@Public()` + `@Throttle({ default: { limit: 60, ttl: 60000 } })`.
  - Bounding-box SQL pre-filter + Haversine filter (`distanceKm <= max_radius_km` khi `HOME`).
  - Lọc đồng thời: `serviceMode`, `specialtyTier`, `gender`, `minPrice`, `maxPrice`, `district`, `q` (escape ký tự đặc biệt LIKE).
  - Tính `minPriceVnd` & `estimatedTravelFeeVnd` trực tiếp từ gói active & cấu hình phí.
  - Explicit projection chống lộ PII (CCCD, key private, email, phone, tọa độ gốc nhà riêng).
  - Unit tests (`experts.service.spec.ts`, `geo.util.spec.ts`) kiểm tra biên bán kính (`distance = max_radius_km`, `> max_radius_km`), thiếu tọa độ khi `HOME`, lọc kết hợp, chống SQL/LIKE wildcard abuse, và không rò rỉ PII.
- **Branch đề xuất:** `feat/t07-expert-search-api`.
- **AC:** Query chuẩn xác, latency local/seeded DB < 300ms, 100% pass unit test & lint.

#### **T-08 — UI Trang chủ, Bộ lọc & Autocomplete địa chỉ (P0 | 3.0 MD | 23–26/12)**
- **Vị trí (theo ADR-002 đã chốt — 24/12/2026):** Triển khai trên **`apps/mobile` (Expo / React Native)**: `HomeScreen.tsx`, `AddressPickerModal.tsx`, `FilterSheetModal.tsx`, `locations.ts`, `expertsApi.ts`. *(Contract REST giữ nguyên để tái sử dụng cho `apps/web` PWA khi triển khai sau.)*
- **Hạng mục kỹ thuật:**
  - Mobile-first UI đồng bộ palette `#0F766E`, tap target ≥ 44px.
  - Toggle `Tại nhà` / `Tại phòng`.
  - Adapter `AddressAutocomplete` (Google Places Autocomplete + nút dùng GPS hiện tại + fallback chọn nhanh quận/huyện Đà Nẵng khi thiếu key hoặc user từ chối quyền định vị). *(Lưu ý: cần bổ sung `expo-location` để bật GPS native trên iOS/Android.)*
  - Filter modal (chuyên môn, giới tính, khoảng giá, quận/huyện khi `CLINIC`, sắp xếp) và giữ nguyên state khi chuyển tab trong `MainAppShell`.
  - Expert card hiển thị **badge `Giãn cơ` vs `VLTL / Nắn chỉnh`**, rating (hoặc `Mới` khi chưa có đánh giá), năm KN, khoảng cách, giá thấp nhất + phụ phí dự kiến.
  - Đủ 4 state UI: Loading Skeleton, Empty State, Error + Retry, Data + Pagination/Load more.
- **Branch đề xuất:** `feat/t08-home-search-ui`.
- **AC:** Gọi API thật từ T-07, giữ trạng thái lọc khi qua lại các tab, xử lý đủ 4 state UI & out-of-radius.

#### **T-09 — API & UI Chi tiết Hồ sơ Chuyên gia (P0 | 2.0 MD | 26–28/12)**
- **Backend (`apps/api/src/modules/experts/`):**
  - `GET /api/v1/experts/:id` (`@Public()`) trả profile public, `estimatedTravelFeeVnd` (tính từ `distanceKm` đã làm tròn theo ADR-004), danh sách bằng cấp xác thực (chỉ title + verified), `homePackages`, `clinicPackages`, `weeklySchedule` (fallback lịch mặc định nếu chưa có bản ghi `expert_availabilities`).
  - `GET /api/v1/experts/:id/reviews` (`@Public()`, phân trang; stub rỗng cho tới T-13).
  - `GET /api/v1/experts/:id/availability-slots` (`@Public()`) dùng interface `AvailabilitySlotProvider` — mặc định đọc `expert_availabilities` (`SCHEDULE_ONLY`, fallback lịch mặc định khi chưa cấu hình), sẵn sàng cắm thuật toán buffer/conflict từ **T-14**.
- **Mobile (`apps/mobile/src/screens/ExpertDetailScreen.tsx`, theo ADR-002):**
  - Header thông tin, huy hiệu xác thực, bằng cấp, đánh giá sao.
  - **2 tab rõ ràng `Tại nhà` / `Tại phòng`** (tự disable tab nếu chuyên gia không hỗ trợ; luôn gửi tọa độ để chặn trường hợp vượt `maxRadiusKm` khi chuyển từ `CLINIC` sang `HOME`).
  - Lịch chọn ngày & slot giờ trống kèm nút Thử lại khi lỗi; chọn gói + slot → điều hướng sang T-10.
- **Branch đề xuất:** `feat/t09-expert-detail`.
- **AC:** Không lộ PII/CCCD, tách đúng giá Tại nhà vs Tại phòng, chặn ngày quá khứ & ngoài bán kính, đủ empty/error/retry states.

---

### Phase 2 — Sprint 2 Core: Pricing, Safety Screening & Booking Summary (T-10 → T-12 | 6.0 MD)

#### **T-11 — API Tính giá & Phụ phí di chuyển tự động (P0 | 1.5 MD | 26–27/12)**
- **Kiến trúc module:** `apps/api/src/modules/pricing/` (`pricing.module.ts`, `pricing.controller.ts`, `pricing.service.ts`, `distance.service.ts`, `dto/pricing-quote.dto.ts`).
- **Hạng mục kỹ thuật:**
  - `POST /api/v1/pricing/quote` (`@Throttle` chặt: 20 req/min/IP) tính hoàn toàn phía server bằng số nguyên VND.
  - Tích hợp Google Distance Matrix API (timeout 3s, cache theo tọa độ làm tròn 3 chữ số thập phân) + fallback có log sang `Haversine × 1.3`.
  - Chặn `OUT_OF_SERVICE_RADIUS` nếu `distanceKm > max_radius_km`.
  - Trả về đầy đủ breakdown: `servicePriceVnd`, `distanceKm`, `distanceSource`, `freeRadiusKm`, `billableKm`, `travelFeeVnd`, `discountVnd`, `totalAmountVnd`, `depositRatePercent`, `depositRequiredVnd`, `remainingAmountVnd`, `cancellationFreeHours`, `quotedAt`, `expiresAt`.
  - Unit tests phủ: `CLINIC` (travelFee = 0), `HOME` trong miễn phí km, `HOME` vượt km, vượt bán kính tối đa, làm tròn VND, fallback khi Google API timeout/500/429.
- **Branch đề xuất:** `feat/t11-pricing-quote-api`.

#### **T-10 — UI & Logic Phiếu sàng lọc y tế 30 giây (P0 | 2.5 MD | 28–30/12)**
- **Backend (`apps/api/src/modules/bookings/` hoặc `health-screenings/`):**
  - Tạo **Migration 2** (sau khi thống nhất với owner T-02/T-14/T-16/T-29).
  - `POST /api/v1/health-screenings` (Auth `CLIENT`) validate vùng đau ≥ 1, thang đau 1–10, đánh giá `hasRedFlag`, từ chối `422 RED_FLAG_BLOCKS_PACKAGE` nếu chọn gói `requiresRedFlagClear = true` khi dính cờ đỏ.
- **Frontend (`apps/web/src/app/booking/screening/page.tsx`):**
  - Form tối ưu hoàn thành trong 30 giây bằng 1 tay.
  - Khi dính ≥ 1 cờ đỏ: hiện cảnh báo y khoa đỏ rõ ràng, **khóa cứng gói `Nắn chỉnh mạnh`** và hướng dẫn đổi gói an toàn hoặc đi khám bác sĩ.
  - Bắt buộc hoàn thành trước khi cho sang T-12.
- **Branch đề xuất:** `feat/t10-health-screening`.

#### **T-12 — UI Màn hình Xác nhận đặt lịch & Tóm tắt đơn (P0 | 2.0 MD | 30/12–01/01)**
- **Frontend (`apps/web/src/app/booking/confirm/page.tsx`):**
  - Gọi `POST /api/v1/pricing/quote` khi vào trang và khi đổi gói/địa chỉ để luôn hiển thị giá mới nhất từ server (hiển thị cảnh báo hết hạn báo giá nếu quá 5 phút kèm nút cập nhật).
  - Hiển thị đủ: thông tin chuyên gia, gói, hình thức, địa chỉ, khung giờ, tóm tắt sàng lọc y tế, bảng breakdown chi phí, số tiền cọc, phần còn lại, chính sách hủy/đổi lịch (hủy trước 4h hoàn 100% cọc).
  - Nếu khách chưa đăng nhập → chuyển tới luồng login (T-05) kèm giữ nguyên booking draft để quay lại không phải nhập lại từ đầu.
  - Tích hợp adapter gọi `POST /api/v1/bookings` (chờ T-15 Redis lock & T-16 VietQR redirect sang màn hình T-17); hỗ trợ xử lý lỗi `409 SLOT_UNAVAILABLE` (mời chọn slot khác), `422 RED_FLAG_BLOCKS_PACKAGE`, `400 OUT_OF_SERVICE_RADIUS`.
  - Tối ưu thao tác 1 tay: Sticky bottom CTA bar có safe-area padding (`env(safe-area-inset-bottom)`).
- **Branch đề xuất:** `feat/t12-booking-confirm-ui`.

---

### Phase 3 — Sprint 3 Client History, SOAP Note & Rating (T-13 | 2.0 MD)

#### **T-13 — UI Lịch sử buổi hẹn, SOAP Note & Đánh giá (P1 | 2.0 MD | 11/01–13/01)**
- **Backend (`apps/api/src/modules/bookings/`):**
  - `GET /api/v1/bookings/me`, `GET /api/v1/bookings/:id`, `GET /api/v1/bookings/:id/session-note` (strict ownership check chống IDOR).
  - `POST /api/v1/bookings/:id/review` (DB transaction: insert `booking_reviews` + recalculate `rating_avg`, `rating_count` trên `expert_profiles`; chặn đánh giá trùng `409` và đơn chưa `COMPLETED` `422`).
- **Frontend (`apps/web/src/app/bookings/page.tsx` & `/bookings/[id]/page.tsx`):**
  - 3 tabs: Sắp tới / Đã hoàn thành / Đã hủy.
  - Chi tiết đơn: timeline trạng thái, breakdown giá snapshot, thẻ **SOAP Note** (từ T-29), form đánh giá 1–5 sao + quick tags + nhận xét.
- **Branch đề xuất:** `feat/t13-booking-history-review`.

---

## 3. Ma trận Phụ thuộc Liên Team (Cross-Team Dependencies)

| Task phụ thuộc (Team khác) | Task của bạn bị ảnh hưởng | Rủi ro nếu trễ | Chiến lược tách phụ thuộc (Decoupling) |
|---|---|---|---|
| **T-02** (DB 10 bảng) | T-07, T-10, T-12, T-13 | Blocker schema | Đề xuất chốt Migration 1 + Migration 2 theo [02-database-design.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/02-database-design.md) trước khi code |
| **T-05** (UI Login PWA) | T-12, T-13 | Không hoàn tất login khi khách xác nhận đặt lịch | Đã có `/login` & `/register` sẵn trên `apps/web`; chỉ cần hỗ trợ param `?next=/booking/confirm` |
| **T-14** (Buffer & slot check) | T-09 | Chưa trừ booking cũ & buffer 45p/15p | Thiết kế interface `AvailabilitySlotProvider` → giai đoạn đầu dùng `SCHEDULE_ONLY`, plug-in sau |
| **T-15 & T-16** (Redis lock & VietQR) | T-12 | Chưa redirect sang thanh toán QR thật | Dùng contract `POST /bookings` thống nhất; hiển thị thông báo/stub rõ ở dev cho tới khi T-15/T-16 merge |
| **T-26** (CRUD gói dịch vụ) | T-10 | Thiếu cờ khóa gói `"Nắn chỉnh mạnh"` | Thêm cột `intensity_level` + `requires_red_flag_clear` mặc định an toàn (`STANDARD`, `false`), thông báo owner T-26 cập nhật form |
| **T-29** (SOAP Note write API) | T-13 | Chưa có dữ liệu SOAP Note thật | Dùng seed data ở dev/staging & xây empty state đẹp khi `session_note` chưa tồn tại |
| **T-35** (System config) | T-11, T-12 | Hardcode % cọc / giờ hủy | Đọc qua `ConfigService` (env default: `DEFAULT_FREE_KM=3`, `DEFAULT_DEPOSIT_RATE=30`, `CANCELLATION_FREE_HOURS=4`) để chuyển sang bảng `system_configs` 1 chỗ duy nhất |

---

## 4. Risk Register (Quản trị Rủi ro)

| ID | Rủi ro | Xác suất | Tác động | Biện pháp giảm thiểu |
|---|---|---|---|---|
| **R-01** | **Dual model `expert_profiles` vs `providers`** làm chuyên gia Admin đã duyệt nhưng không hiện ở T-07 | Cao | Cao | Chốt ADR-001 ngay ở Phase 0; viết integration test kiểm chứng dữ liệu APPROVED |
| **R-02** | **Lộ PII chuyên gia** (CCCD, email, SĐT, địa chỉ nhà) qua endpoint public `@Public()` | Trung bình | **Rất cao** | Explicit column select + output DTO mapper + automated test assert không có key PII trong response JSON |
| **R-03** | **Google Maps API lỗi / vượt quota / chưa có key** | Cao (dev) | Cao | Two-tier geo strategy (Haversine cho T-07, cache + timeout 3s + fallback `Haversine × 1.3` cho T-11) |
| **R-04** | **Client sửa payload giá / bỏ qua sàng lọc y tế cờ đỏ** | Trung bình | **Rất cao** | Server-side Pricing Authority (ADR-004) + double validation cờ đỏ tại backend (`422`) |
| **R-05** | **IDOR ở `bookings/:id`, `session-note`, `review`** | Thấp | **Rất cao** | Luôn lọc `WHERE id = :id AND client_user_id = :userId` + test truy cập chéo user phải trả `403/404` |
| **R-06** | **Trễ tiến độ Sprint 1** (hôm nay 24/12, T-07/T-08 đã bắt đầu từ 23/12) | Cao | Trung bình | Chốt Phase 0 trong nửa ngày; PR nhỏ theo từng task; không code song song cả Mobile + Web trước khi chốt ADR-002 |
| **R-07** | **Lệch `rating_avg` khi có nhiều review đồng thời** | Thấp | Trung bình | Tính lại `rating_avg`/`rating_count` bằng câu SQL aggregate trong cùng DB transaction với insert `booking_reviews` |

---

## 5. Chiến lược Kiểm thử (Test Strategy & Matrix)

| Tầng kiểm thử | Công cụ repo | Phạm vi bắt buộc |
|---|---|---|
| **Unit Tests** | Vitest (`npm run test:api`) | `geo.util.ts` (Haversine, bounding box), `pricing.service.ts` (công thức phí/cọc/rounding/fallback), `health-screening` red-flag matrix, `experts.service.ts` (filter/privacy projection), `bookings.service.ts` (ownership/review transaction) |
| **Security & Edge Tests** | Vitest / Supertest | Route public không lộ PII; route private chặn 401; IDOR chặn truy cập đơn user khác; `forbidNonWhitelisted` chặn field rác; LIKE wildcard sanitize; gửi gói `HIGH_MANIPULATION` khi có cờ đỏ bị chặn `422` |
| **Static Checks & Build** | CI (`.github/workflows/ci.yml`) | `npm run build:shared && npm run build:api && npm run build:web && npm run typecheck && npm run lint && npm run test:api` |
| **Manual / UAT (Mobile-First)** | Safari iOS + Chrome Android (PWA) | Viewport 375px & 430px; GPS allow vs deny; tab Tại nhà / Tại phòng; dính cờ đỏ khóa gói; quay lại sau login giữ draft; empty/loading/error/retry states |

---

## 6. Quy ước Git Branch, PR & Definition of Done (DoD)

- **Branching:** Tách từng feature branch nhỏ từ `dev` (`feat/t07-...`, `feat/t08-...`, ...). Không gộp 4–5 tasks vào 1 PR khổng lồ.
- **PR Checklist:**
  - [ ] Đúng phạm vi task, không có code chết hoặc thư mục thừa.
  - [ ] Nếu sửa `packages/shared/src/`, đã rebuild `dist/`.
  - [ ] Nếu sửa DB schema, có migration `up()` + `down()` đã test revert.
  - [ ] Cập nhật `docs/specs/01-api-contracts.md` nếu contract thay đổi.
  - [ ] Pass đủ 4 lệnh: `npm run build`, `npm run typecheck`, `npm run lint`, `npm run test:api`.
  - [ ] Có unit test cho nghiệp vụ mới & edge cases.
  - [ ] Không commit secret / `.env` / API key thật.
  - [ ] Cập nhật cột `Trạng thái` tương ứng trong Excel (`In Progress` → `Review` → `Done`).

- **Enterprise DoD cho toàn bộ T-07 → T-13:**
  - Luồng end-to-end từ tìm chuyên gia (không login) → xem hồ sơ & lịch → chọn gói → điền phiếu sàng lọc (kiểm chứng cả nhánh có & không cờ đỏ) → xem breakdown giá chính xác → xác nhận đặt lịch → xem lịch sử / SOAP Note / đánh giá chạy thông suốt trên staging.
  - Zero bug mức P0/P1 mở; zero rò rỉ PII trên public endpoints; không phá vỡ luồng Auth/Profile/Availability/Services/Mobile hiện có.
