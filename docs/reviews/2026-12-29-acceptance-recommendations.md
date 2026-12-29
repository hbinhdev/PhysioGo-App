# Remediation Record — Khuyến nghị nghiệm thu (2026-12-29)

- **Nguồn:** Bảng "4. Khuyến nghị nghiệm thu" do người dùng cung cấp trong phiên làm việc, đối chiếu trực tiếp với code hiện tại và các test hợp đồng đang có trong repo (`apps/api/test/approval.e2e-spec.ts`, `apps/api/test/experts.e2e-spec.ts`, `apps/mobile/test/clinic.test.mjs`, `apps/mobile/test/detail.test.mjs`, `apps/mobile/test/address.test.mjs`).
- **Quy ước trạng thái:** `open` | `fixed` | `rejected` | `deferred` | `blocked`.

---

## Findings

### F-01 (P1 — Bắt buộc): Đồng bộ chuyên môn được admin duyệt
- **Status:** `fixed`
- **Requirement source & expected result:**
  - `apps/api/test/approval.e2e-spec.ts`, `apps/api/test/experts.e2e-spec.ts`:
    - Chỉ chấp nhận phê duyệt chuyên môn khớp `expert_profiles.specialty_tier` đối với tài khoản `EXPERT` (`Giãn cơ thể thao` ↔ `STRETCHING`; `Vật lý trị liệu`, `Phục hồi chức năng`, `Nắn chỉnh` ↔ `PHYSIOTHERAPY`). Phê duyệt trộn tier hoặc chuyên môn không ánh xạ phải báo lỗi `SPECIALTY_TIER_MISMATCH`.
    - `ProvidersService.detail()` trả `specialtyTier` và chỉ đánh dấu `eligible: true` khi hồ sơ `APPROVED`, provider `ACTIVE`, tài khoản `ACTIVE`, chuyên môn được duyệt khớp tier, đủ giấy tờ bắt buộc và đủ chứng chỉ còn hạn cho chuyên môn yêu cầu chứng chỉ.
    - `ProvidersService.operation(..., resume)` chặn mở lại (`REVIEW_REQUIRED`) nếu lệch tier hoặc thiếu chứng chỉ bắt buộc/hết hạn.
    - Giữ nguyên hành vi duyệt/mở lại cho tài khoản `PROVIDER` không có `ExpertProfile`.
    - `ExpertsService` (`searchExperts`, `getExpertDetail`, `getAvailabilitySlots`, `getExpertReviews`) và `ServicesService` (`createPackage`/`updatePackage`/`deletePackage`) chỉ cho phép chuyên gia có liên kết `providers`/`provider_applications` hợp lệ, `ACTIVE`, `APPROVED` và khớp `specialty_tier`.
- **Actual result:**
  - `ReviewService.persist` chưa kiểm tra `approvedSpecialtyIds` khớp `ExpertProfile.specialtyTier`.
  - `ProvidersService.detail()` không trả `specialtyTier` và chưa kiểm tra ánh xạ tier / đủ giấy tờ bắt buộc / đủ chứng chỉ.
  - `ProvidersService.operation()` chưa kiểm tra ánh xạ tier / đủ giấy tờ bắt buộc / đủ chứng chỉ khi reactivate.
  - `ExpertsService` và `ServicesService` chỉ kiểm tra `expert_profiles.verification_status = 'APPROVED'`, không đối chiếu `providers`, `provider_applications`, `specialties`.
- **Decision & rationale:** Xác nhận lỗi. Sửa bằng helper dùng chung trong `apps/api/src/modules/providers/expert-approval.ts` để đảm bảo 4 module dùng cùng 1 quy tắc duyệt.
- **Affected files:**
  - `apps/api/src/modules/providers/expert-approval.ts` (mới)
  - `apps/api/src/modules/providers/review.service.ts`
  - `apps/api/src/modules/providers/providers.service.ts`
  - `apps/api/src/modules/experts/experts.service.ts`
  - `apps/api/src/modules/services/services.service.ts`
  - `apps/api/src/modules/providers/providers-sync.spec.ts`
  - `apps/api/src/modules/experts/experts.service.spec.ts`
  - `apps/api/src/modules/services/services.service.spec.ts`
- **Remaining risks:** Các chuyên môn tùy chỉnh do admin tạo thêm chưa có bảng ánh xạ `specialty_tier` riêng trong DB nên chỉ chấp nhận 4 tên chuẩn cho `EXPERT` (giữ hành vi tự do cho `PROVIDER`).

### F-02 (P1 — Bắt buộc): Đồng bộ điều kiện chứng chỉ hết hạn
- **Status:** `fixed`
- **Requirement source & expected result:**
  - `apps/api/test/experts.e2e-spec.ts`, `apps/api/test/approval.e2e-spec.ts`:
    - Tài liệu `APPROVED` có `expiresAt <= now()` được coi là hết hạn ở mọi đường dẫn (`providers`, `experts`, `services`).
    - Chuyên môn được duyệt có `requiresCertificate = true` bắt buộc có `CERTIFICATE` trạng thái `APPROVED` và `(expiresAt IS NULL OR expiresAt > now())`.
    - Tài liệu `REPLACED` hết hạn không làm chặn hồ sơ.
- **Actual result:**
  - `ExpertsService` (`searchExperts`, `findActiveApprovedExpert`) và `ServicesService` (`getApprovedProfile`) chưa kiểm tra hạn tài liệu/chứng chỉ trên `provider_documents`.
  - `ProvidersService.detail()` và `operation()` kiểm tra `expiresAt <= new Date()` nhưng chưa kiểm tra sự tồn tại của giấy tờ bắt buộc và chứng chỉ bắt buộc.
- **Decision & rationale:** Xác nhận lỗi. Hợp nhất vào `expert-approval.ts` (`hasValidApprovedDocuments` & `EXPERT_APPROVAL_SQL`) để dùng cùng biên `expiresAt <= now()` / `expiresAt > now()`.
- **Affected files:** Dùng chung với F-01.
- **Remaining risks:** Không.

### F-03 (P2 — Nên làm): Tách khu vực phòng khám và xuất phát
- **Status:** `blocked`
- **Requirement source & expected result:**
  - `apps/api/test/experts.e2e-spec.ts`, `apps/mobile/test/clinic.test.mjs`, `apps/mobile/test/detail.test.mjs`:
    - Thêm cột `expert_profiles.clinic_district varchar(120)` qua TypeORM migration (không tự suy diễn từ `district`).
    - Expose/nhận `clinicDistrict` qua `@app/shared`, `ExpertProfile`, `CompleteProfileDto`, `UpdateAvailabilityDto`, `UsersService`, `ExpertsService` (`getExpertDetail` ẩn `clinicDistrict` khi `acceptsClinic = false`).
    - Tìm kiếm `CLINIC` lọc theo `clinic_district` và tìm từ khóa `q` theo `clinic_district`/`clinic_address` (không dùng `ep.district`/`u.district`). Tìm kiếm `HOME` giữ lọc theo `COALESCE(ep.district, u.district)`.
    - Trên mobile `AvailabilityScreen`, chuyên gia chỉnh `clinicDistrict` độc lập với `district` xuất phát; chọn GPS xóa `district` cũ về `null` (không gán cứng `'Đà Nẵng'`).
    - Trên mobile `ExpertDetailScreen`, tab `Tại phòng` hiển thị `clinicDistrict` (không fallback về `district`), tab `Tại nhà` hiển thị `district` + khoảng cách.
- **Actual result:**
  - DB/Entity/Shared/DTO chưa có `clinic_district`/`clinicDistrict`.
  - `ExpertsService.searchExperts` dùng chung `COALESCE(ep.district, u.district)` cho cả `HOME` và `CLINIC`.
  - `locations.ts` gán cứng `district: 'Đà Nẵng'` khi lấy GPS.
  - `AvailabilityScreen` chưa có UI chọn `clinicDistrict`.
  - `ExpertDetailScreen` luôn hiển thị `detail.district` bất kể tab `HOME`/`CLINIC`.
- **Decision & rationale:** Xác nhận lỗi. Sửa tối thiểu đúng hợp đồng test và migration forward-compatible (`synchronize: false`).
- **Affected files:**
  - `apps/api/src/database/migrations/1797700000002-ExpertClinicDistrict.ts` (mới)
  - `packages/shared/src/index.ts`
  - `apps/api/src/modules/users/entities/expert-profile.entity.ts`
  - `apps/api/src/modules/users/dto/availability.dto.ts`
  - `apps/api/src/modules/users/dto/complete-profile.dto.ts`
  - `apps/api/src/modules/users/users.service.ts`
  - `apps/api/src/modules/experts/experts.service.ts`
  - `apps/api/src/database/seed-experts.ts`
  - `apps/api/test/experts.e2e-spec.ts` (cập nhật fixture `clinic_district` cho ca `sorts null distances last...` vì chế độ `CLINIC` không còn fallback về `users.district`)
  - `apps/mobile/src/constants/locations.ts`
  - `apps/mobile/src/screens/AvailabilityScreen.tsx`
  - `apps/mobile/src/screens/ExpertDetailScreen.tsx`
- **Remaining risks:** Backend (`clinic_district`, migration, tìm kiếm theo mode `HOME`/`CLINIC`, `users.updateAvailability`) đã pass `experts.e2e-spec.ts` (18/18). Mobile UI (`AvailabilityScreen`, `ExpertDetailScreen`, `locations.ts`) đã pass `tsc --noEmit`, nhưng chưa chạy được Playwright (`clinic.test.mjs`, `detail.test.mjs`) do môi trường không có Chrome / `~/.cache/ms-playwright`. Hồ sơ phòng khám cũ trong DB chưa có `clinic_district` sẽ không hiển thị quận/huyện phòng khám cho tới khi chuyên gia cập nhật lại (tránh suy diễn sai từ địa chỉ xuất phát tại nhà).

### F-04 (P3 — Có thể làm sau): Đồng bộ UI địa chỉ, giới tính, lỗi nhận xét
- **Status:** `blocked`
- **Requirement source & expected result:**
  - `apps/mobile/test/clinic.test.mjs`, `apps/mobile/test/detail.test.mjs`:
    - `HomeScreen`: ở chế độ `CLINIC`, không mặc định hiển thị `'Đà Nẵng'` khi chưa lọc quận/huyện (`'Tất cả quận/huyện · Khám tại phòng'`) hoặc khi `item.district` là `null`.
    - `FilterSheetModal`: bổ sung lựa chọn giới tính `'Khác'` (`OTHER`).
    - `ExpertDetailScreen`: tách fetch đánh giá độc lập với đổi địa chỉ (không refetch khi đổi tọa độ, không chặn chọn slot); hiển thị `'Đang tải đánh giá...'` khi đang tải; hiển thị `'Không tải được đánh giá.'` + nút `'Thử lại'` khi lỗi thay vì báo chưa có nhận xét.
- **Actual result:**
  - `HomeScreen` gán cứng `'Đà Nẵng · Khám tại phòng'` và `item.district ?? 'Đà Nẵng'`.
  - `FilterSheetModal` thiếu option `OTHER` (`'Khác'`).
  - `ExpertDetailScreen` nuốt lỗi review bằng `.catch(...)`, gộp chung `Promise.all` với `getExpertDetail` và refetch review mỗi khi đổi địa chỉ.
- **Decision & rationale:** Xác nhận lỗi. Sửa trực tiếp 3 thành phần mobile đúng hành vi kiểm thử.
- **Affected files:**
  - `apps/mobile/src/screens/HomeScreen.tsx`
  - `apps/mobile/src/components/FilterSheetModal.tsx`
  - `apps/mobile/src/screens/ExpertDetailScreen.tsx`
- **Remaining risks:** Code đã sửa đúng hợp đồng và qua `tsc --noEmit` cho mobile, nhưng chưa chạy được bộ kiểm thử trình duyệt Playwright (`apps/mobile/test/*.test.mjs`) do môi trường không có Chrome / Playwright browser cache và chưa chạy Expo Web port 8093.

---

## Verification Checks

| Check | Status | Command | Notes |
| --- | --- | --- | --- |
| Build workspace (`shared`, `api`, `web`) | `passed` | `npm run build` | Build `shared`, `api`, `web` exit 0 (Next.js static routes 6/6) |
| Typecheck (`shared`, `mobile`) | `passed` | `npm run typecheck` | Pass sau khi siết kiểu `DA_NANG_DISTRICTS` có `district: string` |
| API lint | `passed` | `rtk bypass npm --workspace=apps/api run lint` | `oxlint --type-aware`: 0 warnings, 0 errors (93 files) |
| Web lint | `passed` | `rtk bypass npm --workspace=apps/web run lint` | `eslint`: exit 0, 0 errors |
| API unit tests (full suite) | `failed` | `npm run test:api` | 121/122 passed; 1 timeout (5474ms) pre-existing ở `auth.service.spec.ts` (`register > creates user...`, không thuộc phạm vi sửa). Chạy lại riêng `auth.service.spec.ts` cũng gặp timeout argon2 (>5000ms) ở 2 ca `register` (21/23 passed). Các suite liên quan đều pass 100%: `services` (10/10), `users` (25/25), `experts` (22/22), `providers-sync` (7/7), `places` (10/10), `uploads` (10/10), `geo` (6/6). |
| API e2e tests (disposable PostgreSQL) | `passed` | `pg_virtualenv npm --workspace=apps/api run test:e2e -- approval experts` | Lần 1: 21/22 (`experts.e2e-spec.ts` lỗi fixture thiếu `clinic_district` ở `sorts null distances last...`). Lần 2 (sau khi cập nhật fixture): **22/22 passed** (`approval.e2e-spec.ts` 4/4, `experts.e2e-spec.ts` 18/18). |
| Mobile Playwright tests | `blocked` | `node --test apps/mobile/test/*.test.mjs` | Môi trường không có Chrome / `~/.cache/ms-playwright` và chưa có Expo Web chạy trên cổng 8093. |
