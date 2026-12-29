# PhysioGo — Tài liệu Kỹ thuật Module 2 (T-07 → T-13)

> **Phạm vi:** Module 2 — *Client App: Tìm kiếm, Sàng lọc & Đặt lịch* (T-07 đến T-13, tổng **15.5 Man-days** / 7 tasks)
> **Nguồn kế hoạch:** `Ke_Hoach_Chia_Task_Dev_Booking_VLTL_MVP (1).xlsx` — Sheet `Chi_Tiet_Task` (v2.0 Standalone)
> **Ngày cập nhật:** 24/12/2026 | **Nhánh hiện tại:** `dev` (commit `8342052`)

---

## 1. Bản đồ tài liệu (`docs/`)

| Tài liệu | Mục đích | Đối tượng đọc |
|---|---|---|
| [architecture/01-current-state-audit.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/01-current-state-audit.md) | Kiểm toán hiện trạng repo (`api`, `web`, `mobile`, `shared`, DB migrations) đối chiếu với Excel WBS & danh sách Gap / Blocker | Tech Lead, Dev, QA |
| [architecture/02-adr-t07-t13.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/02-adr-t07-t13.md) | Các quyết định kiến trúc quan trọng (ADR-001 → ADR-006) & Decision Points cần chốt trước khi code | Tech Lead, Product, Dev |
| [specs/01-api-contracts.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/01-api-contracts.md) | Thiết kế REST API contracts, `@app/shared` DTOs, Auth/CSRF/Rate-limit, Error codes cho T-07 → T-13 & interface phụ thuộc | Backend, Frontend, Mobile |
| [specs/02-database-design.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/02-database-design.md) | Thiết kế bổ sung migration PostgreSQL (tọa độ gốc, rating, `bookings`, `health_screenings`, `session_notes`, `booking_reviews`), index & rollback | Backend, DBA |
| [specs/03-domain-rules-and-ui-spec.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/specs/03-domain-rules-and-ui-spec.md) | Nghiệp vụ Haversine/Distance Matrix, công thức tính giá/phụ phí/cọc, logic cờ đỏ y tế 30s, state machine & UI spec cho T-08, T-09, T-10, T-12, T-13 | Frontend, Mobile, Backend, QA |
| [plans/t07-t13-execution-plan.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/plans/t07-t13-execution-plan.md) | Kế hoạch triển khai theo chuẩn Enterprise: Phase, Critical Path, Cross-team Dependencies, Risk Register, Test Matrix, Branch/PR & DoD | Toàn team |
| [plans/t10-t11-implementation-plan.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/plans/t10-t11-implementation-plan.md) | Kế hoạch triển khai chi tiết T-11 (Pricing Quote API) & T-10 (Migration, Health Screenings API, Mobile UI 30s, TDD & Live test matrix) | Backend, Mobile, QA |

---

## 2. Tóm tắt phạm vi công việc (T-07 → T-13)

| Task ID | Mã PRD | Tên Task | Sprint | Vai trò gốc | Ưu tiên | Est. (MD) | Lịch Excel | Phụ thuộc |
|---|---|---|---|---|---|---|---|---|
| **T-07** | C-02 | API Tìm kiếm & Lọc chuyên gia theo bán kính | Sprint 1 | Backend Dev | P0 - Critical | 2.5 | 23/12 – 25/12/2026 | T-02 |
| **T-08** | C-02 | UI Trang chủ, Bộ lọc & Autocomplete địa chỉ | Sprint 1 | Frontend Dev | P0 - Critical | 3.0 | 23/12 – 26/12/2026 | T-07 |
| **T-09** | C-03 | API & UI Chi tiết Hồ sơ Chuyên gia | Sprint 1 | Frontend Dev | P0 - Critical | 2.0 | 26/12 – 28/12/2026 | T-07 |
| **T-10** | C-04 | UI & Logic Phiếu sàng lọc y tế 30 giây | Sprint 2 | Frontend Dev | P0 - Critical | 2.5 | 28/12 – 30/12/2026 | T-09 |
| **T-11** | C-04 | API Tính giá & Phụ phí di chuyển tự động | Sprint 2 | Backend Dev | P0 - Critical | 1.5 | 26/12 – 27/12/2026 | T-07 |
| **T-12** | C-05 | UI Màn hình Xác nhận đặt lịch & Tóm tắt đơn | Sprint 2 | Frontend Dev | P0 - Critical | 2.0 | 30/12 – 01/01/2027 | T-10, T-11 |
| **T-13** | C-07 | UI Lịch sử buổi hẹn, SOAP Note & Đánh giá | Sprint 3 | Frontend Dev | P1 - High | 2.0 | 11/01 – 13/01/2027 | T-29 |
| **Tổng** | | **7 Tasks (Module 2)** | **S1–S3** | | | **15.5** | **23/12 – 13/01/2027** | |

---

## 3. Quy tắc vận hành tài liệu & code

Tuân thủ [AGENTS.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/AGENTS.md):
- **Không tạo thư mục rỗng / file chết**: Mọi file trong `docs/` phải được cập nhật khi API contract, schema hoặc ADR thay đổi.
- **Single Source of Truth cho types**: Mọi request/response interface dùng chung giữa `api`, `web`, `mobile` phải đặt trong `packages/shared/src/` và chạy `npm run build:shared` sau khi sửa.
- **Schema DB bắt buộc qua Migration**: `synchronize: false`, mọi thay đổi DB nằm ở `apps/api/src/database/migrations/`.
- **Kiểm tra bắt buộc trước mỗi PR**:
  ```bash
  npm run build       # shared + api + web
  npm run typecheck   # shared + mobile
  npm run lint        # api (oxlint) + web (eslint)
  npm run test:api    # vitest unit tests
  ```

---

## 4. Các quyết định cần chốt trước khi triển khai Phase 1

Xem chi tiết tại [architecture/02-adr-t07-t13.md](file:///home/hoangpd/Data/Projects/PhysioGo-App/docs/architecture/02-adr-t07-t13.md):
1. **Nền tảng UI mục tiêu (Web PWA vs Mobile Expo)**: Repo hiện có sẵn UI mock ở `apps/mobile` (`HomeScreen.tsx`) nhưng Excel mô tả `Client PWA (Next.js)` ở `apps/web`. Cần chốt build trên `apps/web` trước, `apps/mobile` trước, hay song song.
2. **Nguồn dữ liệu Chuyên gia chuẩn (Dual Model)**: Thống nhất giữa `expert_profiles` (đang dùng bởi Profile/Availability/Services/Mobile) và `providers` / `provider_applications` (đang dùng bởi Admin review).
3. **Nhà cung cấp Maps/Places/Distance Matrix**: Google Maps API (tốn phí, cần API key riêng cho FE/BE) vs fallback Haversine + OSM/Nominatim trong môi trường dev/staging.
4. **Cơ chế phân loại gói "Nắn chỉnh mạnh" (T-10)**: Bổ sung cột cờ cấu trúc trong DB (`manipulation_level` / `is_strong_manipulation`) thay vì kiểm tra cứng theo tên gói.
5. **Ranh giới contract với T-14, T-15, T-16, T-29**: Chốt schema `bookings`, `session_notes` và endpoint slot trống / tạo đơn trước để dev T-07..T-13 không bị block.
