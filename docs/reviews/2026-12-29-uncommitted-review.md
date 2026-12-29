# Remediation Record — Uncommitted Working Tree Review (2026-12-29)

- **Nguồn:** Review toàn bộ working tree chưa commit (đối chiếu `AGENTS.md` và `docs/**/*.md`), bỏ qua `F-01..F-04` đã ghi nhận trong [2026-12-29-acceptance-recommendations.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/reviews/2026-12-29-acceptance-recommendations.md).
- **Quy trình bắt buộc:** Record → TDD RED → Fix → Verify GREEN → Reconcile.
- **Trạng thái hợp lệ:** `open` | `fixed` | `rejected` | `deferred` | `blocked`.

---

## Findings

### REV-01 (High): `seed-experts.ts` thiếu liên kết `providers`, `provider_applications`, `provider_documents`
- **Status:** `fixed`
- **Requirement source & expected result:** [02-database-design.md §4](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/02-database-design.md) — seed dev phải tạo được chuyên gia dùng ngay cho T-07 → T-13, hiển thị trong `GET /experts` và `GET /experts/:id`.
- **Actual result:** `seed-experts.ts` chỉ insert `users`, `expert_profiles`, `expert_credentials`, `expert_service_packages`, `expert_availabilities`; thiếu `providers`, `provider_applications`, `provider_documents` nên toàn bộ 6 chuyên gia bị chặn (0 kết quả search, `404` detail/slots, `403` create package).
- **Decision & rationale:** Xác nhận lỗi. Refactor export `seedExperts(ds)` (idempotent) và seed đầy đủ `providers`, `provider_applications` (`APPROVED`, `approved` khớp tier), `provider_documents` (`IDENTITY_FRONT`, `IDENTITY_BACK`, `CERTIFICATE` cho chuyên môn cần chứng chỉ).
- **Affected files:** `apps/api/src/database/seed-experts.ts`, `apps/api/test/seed-and-migrations.e2e-spec.ts`.
- **Remaining risks:** Không.

### REV-02 (High): Xung đột timestamp migration `1797700000002` với kế hoạch T-10/T-12
- **Status:** `fixed`
- **Requirement source & expected result:** [02-database-design.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/02-database-design.md) & [t10-t11-implementation-plan.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/plans/t10-t11-implementation-plan.md) — không trùng timestamp migration.
- **Actual result:** Migration thực tế `1797700000002-ExpertClinicDistrict.ts` trùng số thứ tự dự kiến cho `HealthScreeningsAndPackageIntensity` / `BookingsScreeningReviews`.
- **Decision & rationale:** Giữ nguyên file migration đã kiểm thử, cập nhật tên/timestamp dự kiến trong các file tài liệu `.md` sang `1797700000003+` và đồng bộ `clinic_district` / `ADR-001` / `ADR-003`.
- **Affected files:** `docs/specs/02-database-design.md`, `docs/plans/t10-t11-implementation-plan.md`, `docs/specs/01-api-contracts.md`, `docs/architecture/01-current-state-audit.md`, `docs/architecture/02-adr-t07-t13.md`, `docs/plans/t07-t13-execution-plan.md`.
- **Remaining risks:** Không.

### REV-03 (Medium): Đổi `specialtyTier` trong `completeProfile` không đồng bộ `provider_applications.requested`
- **Status:** `fixed`
- **Requirement source & expected result:** [02-adr-t07-t13.md ADR-001](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/02-adr-t07-t13.md) — đồng bộ dual model `expert_profiles` ↔ `provider_applications`.
- **Actual result:** `UsersService.completeProfile` tắt gói tier cũ và reopen đơn review nhưng giữ nguyên `provider_applications.requested` cũ.
- **Decision & rationale:** Xác nhận lỗi. Khi `existingExpert.specialtyTier !== ep.specialtyTier` và có `application`, reset `approved = []` và cập nhật `requested` sang chuyên môn chuẩn tương ứng tier mới (`Giãn cơ thể thao` cho `STRETCHING`, `Vật lý trị liệu` cho `PHYSIOTHERAPY`) nếu tìm thấy trong bảng `specialties`.
- **Affected files:** `apps/api/src/modules/users/users.service.ts`, `apps/api/src/modules/users/users.service.spec.ts`.
- **Remaining risks:** Nếu DB chưa có tên chuyên môn chuẩn (rất hiếm), giữ nguyên `requested` cũ để admin xử lý thủ công.

### REV-04 (Medium): `PlacesService.details()` chuyển tiếp `placeId` của Goong sang Google Places khi lỗi tạm thời
- **Status:** `fixed`
- **Requirement source & expected result:** [01-api-contracts.md §1](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/01-api-contracts.md) — proxy tiết kiệm quota, không gọi chéo ID khác provider.
- **Actual result:** Trong vòng lặp `remoteChain`, nếu `detailsGoong(placeId)` lỗi, code tiếp tục gọi `detailsGoogle(placeId)` với ID riêng của Goong.
- **Decision & rationale:** Xác nhận lỗi. `details()` chỉ gọi remote provider đầu tiên khả dụng; lỗi thì trả `PLACE_DETAILS_UNAVAILABLE` ngay (chỉ failover ở `autocomplete()`).
- **Affected files:** `apps/api/src/modules/experts/places.service.ts`, `apps/api/src/modules/experts/places.service.spec.ts`.
- **Remaining risks:** Không.

### REV-05 (Medium): `UsersService.completeProfile` chưa chặn scheme nguy hiểm trong `avatarUrl`
- **Status:** `fixed`
- **Requirement source & expected result:** [02-adr-t07-t13.md ADR-006](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/02-adr-t07-t13.md) — validate input ngoài, không lưu URL scheme không an toàn (`javascript:`, `data:`, ...).
- **Actual result:** Chỉ kiểm tra regex `/private/`, chưa kiểm tra scheme URL.
- **Decision & rationale:** Xác nhận lỗi. Chấp nhận rỗng (xóa), URL `http://`/`https://` hợp lệ, hoặc public storage key (không chứa `private`, không có prefix scheme `^[a-z][a-z0-9+.-]*:`).
- **Affected files:** `apps/api/src/modules/users/users.service.ts`, `apps/api/src/modules/users/users.service.spec.ts`.
- **Remaining risks:** Không.

### REV-06 (Medium): `ExpertDetailScreen` xóa trắng toàn bộ màn hình khi lỗi mạng lúc đổi địa chỉ
- **Status:** `blocked`
- **Requirement source & expected result:** [03-domain-rules-and-ui-spec.md §5.2](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/03-domain-rules-and-ui-spec.md) — giữ state đã chọn khi refresh khoảng cách tạm lỗi.
- **Actual result:** `loadDetail()` gọi `setErrorMsg(...)` ngay cả khi `hasDetailRef.current === true`, thay thế toàn bộ màn hình bằng trang lỗi.
- **Decision & rationale:** Xác nhận lỗi. Tách `locationRefreshError`: khi đã có `detail`, giữ hồ sơ/gói/slot cũ, khóa tiếp tục `HOME` do chưa biết bán kính mới, và hiện banner lỗi inline + nút `Thử lại`.
- **Affected files:** `apps/mobile/src/screens/ExpertDetailScreen.tsx`.
- **Remaining risks:** Đã sửa code (`locationRefreshError`) và qua `tsc --noEmit` mobile, nhưng chưa chạy được Playwright do môi trường thiếu Chrome / `~/.cache/ms-playwright`.

### REV-07 (Medium): `UsersService.updateAvailability` clamp `freeTravelRadiusKm > maxRadiusKm` thay vì trả `400`
- **Status:** `rejected`
- **Requirement source & expected result:** [02-database-design.md §2.3](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/02-database-design.md) (`CHECK free_travel_radius_km <= max_radius_km`) và unit test hiện hành [users.service.spec.ts](file:///home/hoangpd/Data/Projects/PhysioGo-App/apps/api/src/modules/users/users.service.spec.ts).
- **Actual result:** API clamp `Math.min(dto.freeTravelRadiusKm, dto.maxRadiusKm)` (được khẳng định rõ trong unit test hiện có `updates freeTravelRadiusKm and location fields on updateAvailability` với `freeTravelRadiusKm: 15, maxRadiusKm: 10 -> 10`).
- **Decision & rationale:** **Bác bỏ** việc đổi thành `400` vì hành vi clamp đã được test hiện hành khóa hợp đồng và vẫn đảm bảo ràng buộc DB `free_travel_radius_km <= max_radius_km`.
- **Affected files:** Không sửa.
- **Remaining risks:** UI mobile vẫn validate chặt hơn API (`freeKm <= radius`), không gây lỗi dữ liệu.

### REV-08 (Low): `apps/api/tsconfig.build.tsbuildinfo` bị tracked/modified
- **Status:** `deferred`
- **Requirement source & expected result:** Hygiene repo.
- **Actual result:** File buildinfo xuất hiện trong `git diff`.
- **Decision & rationale:** Hoãn — không tự ý thao tác Git index/untrack khi chưa có ủy quyền từ người dùng.
- **Affected files:** Không sửa.
- **Remaining risks:** Không ảnh hưởng runtime.

### REV-09 (Low): `LoginScreen` hiển thị nội dung pháp lý bằng `setError` trên native
- **Status:** `blocked`
- **Requirement source & expected result:** UX chính xác, không hiển thị điều khoản trong banner lỗi màu đỏ.
- **Actual result:** Trên iOS/Android, nhấn `Điều khoản sử dụng` / `Chính sách bảo mật y tế` gọi `setError(msg)`.
- **Decision & rationale:** Xác nhận lỗi. Đổi sang `Alert.alert` trên native.
- **Affected files:** `apps/mobile/src/screens/LoginScreen.tsx`.
- **Remaining risks:** Đã đổi sang `Alert.alert` trên native và qua `tsc --noEmit` mobile, nhưng chưa kiểm thử runtime trên thiết bị/máy ảo native.

### REV-10 (Low): `PlaceAutocompleteQueryDto` / `PlaceDetailsQueryDto` nhận chuỗi toàn khoảng trắng & `toOptionalNumber` coerce mảng rỗng thành `0`
- **Status:** `fixed`
- **Requirement source & expected result:** [01-api-contracts.md §1–§2](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/01-api-contracts.md) — validate chặt query params.
- **Actual result:** `"   "` qua `@MinLength(2)`; `['']` bị `Number([''])` đổi thành `0`.
- **Decision & rationale:** Xác nhận lỗi. Thêm `@Transform` trim cho `places.dto.ts` và chặn `Array.isArray(value)` / non-primitive trong `toOptionalNumber`.
- **Affected files:** `apps/api/src/modules/experts/dto/places.dto.ts`, `apps/api/src/modules/experts/dto/search-experts.dto.ts`, `apps/api/src/modules/experts/experts.service.spec.ts`, `apps/api/src/modules/experts/places.service.spec.ts`.
- **Remaining risks:** Không.

### REV-11 (Low): `resolvePlaceCoordinates()` chưa truyền `AbortSignal`
- **Status:** `blocked`
- **Requirement source & expected result:** Tránh rò rỉ request upstream khi đóng modal/đổi lựa chọn.
- **Actual result:** `fetchPlaceJson(url)` không có `signal` trong `resolvePlaceCoordinates`.
- **Decision & rationale:** Xác nhận lỗi. Truyền `AbortSignal` và abort trong `AddressPickerModal` khi đóng modal, đổi query hoặc chọn địa chỉ/GPS mới.
- **Affected files:** `apps/mobile/src/constants/locations.ts`, `apps/mobile/src/components/AddressPickerModal.tsx`.
- **Remaining risks:** Đã truyền `AbortSignal` và abort trong `AddressPickerModal`, qua `tsc --noEmit` mobile; chưa chạy lại `address.test.mjs` do thiếu Chrome / `~/.cache/ms-playwright`.

### REV-12 (Low): Đồng bộ mô tả quick filter chips trong `03-domain-rules-and-ui-spec.md`
- **Status:** `fixed`
- **Requirement source & expected result:** [03-domain-rules-and-ui-spec.md §5.1](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/03-domain-rules-and-ui-spec.md).
- **Actual result:** Spec ghi đưa tất cả filter chip ra ngoài; code hiện đưa Chuyên môn + nút `Bộ lọc` mở `FilterSheetModal` (Giới tính, Quận/huyện, Khoảng giá, Sắp xếp).
- **Decision & rationale:** Cập nhật tài liệu cho khớp UX thực tế đã tối ưu màn hình nhỏ.
- **Affected files:** `docs/specs/03-domain-rules-and-ui-spec.md`.
- **Remaining risks:** Không.

### REV-13 (Low): `getBoundingBox` antimeridian & index `clinic_district`
- **Status:** `deferred`
- **Requirement source & expected result:** Tối ưu hóa mở rộng.
- **Actual result:** Clamp ±180° không ảnh hưởng phạm vi VN; `clinic_district` chưa có index riêng.
- **Decision & rationale:** Hoãn — không tạo migration suy đoán khi chưa có nhu cầu đo đạc quy mô.
- **Affected files:** Không sửa.
- **Remaining risks:** Không.

---

## Test Coverage Gaps

- **TC-01** (`fixed`): Đã thêm `apps/api/src/modules/experts/experts.controller.spec.ts` (5/5 passed — `@Public()`, `@Throttle` 60/30, `forbidNonWhitelisted`, `ParseUUIDPipe`, `404`, whitespace `places`, array query).
- **TC-02** (`fixed`): Đã thêm e2e test `seedExperts` idempotency (2 lần gọi → 6 experts, 10 packages, đủ liên kết duyệt, hiển thị 5 `HOME` / 4 `CLINIC` / 6 unique).
- **TC-03** (`fixed`): Đã thêm e2e test migration `down() -> up()` cho `1797700000001` và `1797700000002` (passed).
- **TC-04** (`fixed`): Đã thêm unit test `UsersService` cho `clinicDistrict`, đổi `specialtyTier` đồng bộ `provider_applications.requested`, chặn `javascript:`/`data:`/`ftp:` trong `avatarUrl`.
- **TC-05** (`fixed`): Đã thêm unit test `PlacesService` (`details()` không failover Goong→Google), `places.dto.ts` (whitespace), `search-experts.dto.ts` (`['']`).
- **TC-06** (`blocked`): Mobile Playwright tests — môi trường hiện chưa có Chrome / `~/.cache/ms-playwright` và chưa chạy Expo Web port 8093.

---

## Verification Checks

| Check | Status | Command | Notes |
| --- | --- | --- | --- |
| TDD RED — API unit tests | `failed` (expected RED) | `npm --workspace=apps/api run test -- experts.controller.spec.ts experts.service.spec.ts places.service.spec.ts users.service.spec.ts` | 6/67 fail đúng các defect mới (`REV-03`, `REV-04`, `REV-05`, `REV-10`) trước khi sửa code |
| TDD RED — API e2e seed/migrations | `failed` (expected RED) | `pg_virtualenv npm --workspace=apps/api run test:e2e -- seed-and-migrations` | Migration `down() -> up()` pass; `seed-experts.ts` fail do tự kết nối `.env` (`127.0.0.1:5432`) thay vì export `seedExperts(ds)` |
| Build workspace | `passed` | `npm run build && npm run typecheck` | Build `shared`, `api`, `web` (Next.js 6/6 static routes) exit 0 |
| Typecheck (`shared`, `mobile`) | `passed` | `npm run build && npm run typecheck` | `tsc --noEmit` pass cả `shared` và `mobile` |
| Lint (`api`, `web`) | `passed` | `rtk bypass npm --workspace=apps/api run lint && rtk bypass npm --workspace=apps/web run lint` | API `oxlint`: 0 warnings, 0 errors (95 files); Web `eslint`: 0 errors |
| API unit tests (GREEN) | `passed` | `npm --workspace=apps/api run test -- experts.controller.spec.ts experts.service.spec.ts places.service.spec.ts users.service.spec.ts services.service.spec.ts providers-sync.spec.ts geo.util.spec.ts` | **90/90 passed** (7/7 files: `places` 11, `experts` 23, `users` 28, `experts.controller` 5, `geo` 6, `services` 10, `providers-sync` 7). Lưu ý: `auth.service.spec.ts` có lỗi pre-existing timeout argon2 (>5000ms) đã ghi nhận trước đó và không sửa. |
| API e2e tests (GREEN) | `passed` | `pg_virtualenv npm --workspace=apps/api run test:e2e -- approval experts seed-and-migrations` | **24/24 passed** (3/3 files: `approval` 4/4, `experts` 18/18, `seed-and-migrations` 2/2). |
| Mobile Playwright tests | `blocked` | `node --test apps/mobile/test/*.test.mjs` | Thiếu Chrome / `~/.cache/ms-playwright` và chưa chạy Expo Web port 8093 |
