# 01 — Kiểm toán Hiện trạng Repository (T-07 → T-13)

> Báo cáo được tổng hợp trực tiếp từ source code thực tế trên nhánh `dev` (commit `8342052`), không dựa trên giả định từ file Excel.

---

## 1. Sai lệch giữa trạng thái Excel và Source Code thực tế

Trong Excel, T-02 đang ghi `In Progress` và T-03 → T-06 ghi `Todo`, nhưng thực tế repo đã hoàn thiện phần lớn nền tảng Auth, Profile, Availability và Service Packages:

| Hạng mục | Trạng thái trên repo | File/Migration bằng chứng |
|---|---|---|
| Monorepo, Docker (PG 16 + Redis 7), CI | ✅ Có sẵn | `package.json`, `docker-compose.yml`, `.github/workflows/ci.yml` |
| Auth (Local + Email OTP + Firebase + Cookie/Bearer + CSRF) | ✅ Có sẵn | `apps/api/src/modules/auth/*`, migrations `1797300000000`–`1797300000002`, `1797600000000` |
| Device Token FCM (`POST /users/devices`) | ✅ Có sẵn | `apps/api/src/modules/users/users.controller.ts`, `user-device.entity.ts` |
| Upload Presigned URL (S3/R2 & Cloudinary) | ✅ Có sẵn | `apps/api/src/modules/uploads/*`, `1797500000000-CloudImages.ts` |
| Hồ sơ Chuyên gia (`expert_profiles`, `expert_credentials`) | ✅ Có sẵn (thiếu tọa độ & rating) | `apps/api/src/modules/users/entities/expert-profile.entity.ts`, `1797300000003-UserProfiles.ts` |
| Lịch làm việc & bán kính (`expert_availabilities` + cột trên `expert_profiles`) | ✅ Có sẵn | `apps/api/src/modules/users/entities/expert-availability.entity.ts`, `1797600000001-ExpertAvailabilities.ts` |
| Gói dịch vụ (`expert_service_packages`) | ✅ Có sẵn (chỉ có CRUD của chủ sở hữu) | `apps/api/src/modules/services/*`, `1797600000003`–`1797600000005` |
| Admin duyệt Provider (`providers`, `provider_applications`, ...) | ✅ Có sẵn (mô hình bảng riêng!) | `apps/api/src/modules/providers/*`, `1797400000002-ProviderReview.ts` |
| `apps/web` (Next.js 16.5.1 + Tailwind 4 + PWA) | 🟡 Mới có Auth (`/login`, `/register`) | `apps/web/src/app/*`, `apps/web/public/manifest.json`, `sw.js` (`page.tsx` vẫn là mặc định) |
| `apps/mobile` (Expo 58 + RN 0.88.2) | 🟡 Có UI Home/Experts (mock), Profile, Services, Availability | `apps/mobile/src/screens/HomeScreen.tsx` (dùng mảng cứng `SPECIALISTS`) |

---

## 2. Phân tích Gap chi tiết theo từng Task (T-07 → T-13)

### 2.1. Backend & Database Gaps

| Gap ID | Liên quan | Mô tả chi tiết | Mức độ |
|---|---|---|---|
| **GAP-DB-01** | T-07, T-11 | Bảng `expert_profiles` **chưa có** tọa độ gốc (`base_lat`, `base_lng`), địa chỉ gốc (`base_address`), `district` riêng của điểm làm việc (hiện `district` nằm ở `users`), và `free_travel_radius_km` (X km miễn phí đầu). | **Blocker** |
| **GAP-DB-02** | T-07, T-09 | **Sai lệch tên cột**: Excel ghi `max_travel_radius_km`, repo đang dùng `max_radius_km`. Cần giữ nguyên `max_radius_km` trong DB/API nội bộ để không phá breaking change với `UpdateAvailabilityDto` & Mobile. | Low (Doc) |
| **GAP-DB-03** | T-07, T-09, T-13 | Chưa có bảng `booking_reviews` và chưa có cột tổng hợp `rating_avg`, `rating_count` trên `expert_profiles` (cũng chưa có bảng lưu chuyên môn chuẩn hóa nếu lọc theo nhiều chuyên môn). | **Blocker** |
| **GAP-DB-04** | T-10 | Bảng `expert_service_packages` chỉ có `specialty_tier` (`STRETCHING` \| `PHYSIOTHERAPY`), **chưa có cờ phân biệt** gói có bao gồm thao tác "Nắn chỉnh mạnh" (`requires_red_flag_clear` / `intensity_level`). | **High** |
| **GAP-DB-05** | T-09, T-10, T-12, T-13 | Chưa có bảng `bookings`, `health_screenings`, `session_notes` (SOAP Note), `transactions` (phụ thuộc phối hợp T-02, T-14, T-16, T-29). | **Blocker** |
| **GAP-ARCH-01** | T-07, T-09 | **Dual Data Model**: Tồn tại song song `expert_profiles` (`verification_status`) và `providers` / `provider_applications` (`status`). Khi Admin duyệt bên `providers`, cần xác minh có đồng bộ sang `expert_profiles.verification_status = 'APPROVED'` hay không. | **Critical** |
| **GAP-SEC-01** | T-07, T-09 | `AuthGuard` đang là **global `APP_GUARD`** — mọi endpoint không gắn `@Public()` đều yêu cầu đăng nhập. Theo T-05 AC, khách chưa đăng nhập vẫn phải xem được danh sách chuyên gia, hồ sơ và lịch trống → cần gắn `@Public()` rõ ràng và whitelist DTO trả về (tuyệt đối không lộ `idCardNumber`, `idCardFrontKey`, `idCardBackKey`, `email`, `phone`, tọa độ nhà riêng chính xác). | **Critical** |
| **GAP-API-01** | T-07, T-09, T-11 | Chưa có module public discovery (`experts`), chưa có endpoint tính giá (`pricing/quote`), chưa có client endpoints cho `bookings`, `health-screenings`, `reviews`. | **Blocker** |
| **GAP-CFG-01** | T-08, T-11 | Thiếu biến môi trường cho Google Maps API (`GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`), cấu hình giá/phí/cọc (`DEFAULT_FREE_KM`, `DEFAULT_DEPOSIT_RATE`, `CANCELLATION_FREE_HOURS`). Redis (`REDIS_HOST`, `REDIS_PORT`) có trong `.env.example` & `docker-compose.yml` nhưng chưa có Redis client package trong `apps/api/package.json`. | **High** |

### 2.2. Frontend / Mobile Gaps

| Gap ID | Liên quan | Mô tả chi tiết | Mức độ |
|---|---|---|---|
| **GAP-FE-01** | T-08, T-09, T-10, T-12, T-13 | `apps/web/src/app/page.tsx` vẫn là template Next.js mặc định; `apps/web/src/lib/authApi.ts` chỉ hỗ trợ `GET`/`POST`, chưa có HTTP client dùng chung cho PATCH/PUT/DELETE hoặc public API. | **High** |
| **GAP-FE-02** | T-08..T-13 | `apps/mobile/src/screens/HomeScreen.tsx` đang dùng dữ liệu hardcode (`SPECIALISTS`) và chưa có màn hình Expert Detail, Health Screening, Booking Summary, Booking History/SOAP/Review. | **High** |
| **GAP-FE-03** | T-08..T-13 | Thiếu bộ shared types cho Discovery, Expert Detail, Slot Availability, Health Screening, Pricing Quote, Booking, SOAP Note, Review trong `packages/shared/src/index.ts`. | **High** |
| **GAP-FE-04** | T-08..T-13 | `apps/web` đang dùng `next@16.5.1` (cần đọc `node_modules/next/dist/docs/` trước khi viết code mới và không dùng `next/font/google` nếu môi trường build offline theo `AGENTS.md`). | Medium |

### 2.3. Side Discoveries (Phát hiện ngoài phạm vi — chỉ ghi nhận, không tự ý sửa)

1. **`.env.example`** đã được dọn conflict marker `<<<<<<< HEAD` cũ và bổ sung `PLACES_PROVIDER`, `GOONG_API_KEY`, `GOOGLE_MAPS_API_KEY`, `PHOTON_BASE_URL` (cùng `expo-location` trên `apps/mobile`).
2. **Không nhất quán cổng API trong tài liệu**: `apps/api/src/main.ts` và `.env.example` dùng port `8000`, trong khi `AGENTS.md` (root) và `README.md` (root) ghi port `3001`.
3. **Auth CORS/CSRF trên Web**: `AuthGuard` chặn request khác `GET/HEAD/OPTIONS` nếu không có Bearer token hoặc (`origin` nằm trong `CORS_ORIGIN` + `x-csrf: 1`). Khi test `POST /pricing/quote` hoặc `POST /bookings`, FE web phải gửi `x-csrf: 1` (và `credentials: 'include'`), còn Mobile native gửi `x-client-platform: mobile` + `x-csrf: 1` hoặc `Authorization: Bearer <token>`.
4. **Cài đặt `next-env` & `apps/api` ESM**: `apps/api` dùng ESM (`"type": "module"`, import nội bộ phải có `.js`), test chạy bằng **Vitest** (`vi.fn()`, không dùng `jest.fn()`), lint bằng `oxlint --type-aware`.
5. **NestJS Observe**: `apps/api/package.json` có `@nestjs/observe` nhưng `app.module.ts` chưa gắn cấu hình liên kết — không ảnh hưởng T-07..T-13.
6. **Quy tắc `apps/mobile/AGENTS.md`**: Nếu mở rộng điều hướng trên Mobile nhiều màn hình, cân nhắc giữ `MainAppShell` gọn hoặc thống nhất với team về Expo Router trước khi thêm navigator mới.

---

## 3. Khả năng tái sử dụng ngay từ codebase hiện có

- **Shared enums/types (`packages/shared/src/index.ts`)**: `Gender`, `SpecialtyTier`, `ServiceMode`, `VerificationStatus`, `WeeklyScheduleSlot`, `ExpertAvailabilityConfig`, `ExpertServicePackage`, `PaginatedResponse<T>`, `ApiResponse<T>`.
- **Design tokens (`apps/mobile/src/theme/tokens.ts`)**: Brand color `#0F766E` (teal), khớp với `apps/web/src/app/layout.tsx` (`themeColor: "#0f766e"`).
- **Backend utilities**: `AuthGuard` (`@Public()`, `@Roles()`), `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), `ThrottlerGuard` (default 100 req/phút, override qua `@Throttle`), `UploadsService` (sinh URL hiển thị avatar/credential đã lưu bằng `fileKey`).
- **PWA shell (`apps/web`)**: `PwaRegister.tsx`, `manifest.json`, `sw.js`, `NotificationPermissionBanner.tsx`.
