# Project Structure & Coding Rules

Tài liệu này quy định chuẩn phân bổ code trong monorepo **app-start-up** để mọi thành viên và AI agent tuân thủ thống nhất, **tuyệt đối không tạo thư mục thừa hoặc file không được sử dụng**.

---

## 1. Bản đồ cấu trúc Monorepo

```text
.
├── .github/workflows/       # CI/CD workflows
├── apps/
│   ├── api/                 # Backend NestJS + TypeORM + PostgreSQL (port 3001)
│   ├── web/                 # Web Frontend Next.js App Router + TailwindCSS (port 3000)
│   └── mobile/              # Mobile React Native (Expo + TypeScript)
├── packages/
│   └── shared/              # Shared types, contracts, constants (@app/shared)
├── docker-compose.yml       # PostgreSQL local dev
├── .env.example             # Mẫu biến môi trường dùng chung
└── package.json             # Root workspaces & scripts
```

---

## 2. Quy tắc phân bổ code từng workspace

### 2.1. `packages/shared` (`@app/shared`)
- **Chỉ đặt ở đây**: types, interfaces, API response/request contracts, enums, validation schemas dùng chung giữa **ít nhất 2 apps** (`web`, `api`, `mobile`).
- **Không đặt ở đây**: logic phụ thuộc framework (React, NestJS, React Native, TypeORM).
- Sau khi sửa `packages/shared/src/`, phải chạy `npm run build:shared` để cập nhật `dist/`.

### 2.2. `apps/api` (NestJS + PostgreSQL)
Tổ chức theo **Feature Module** trong `apps/api/src/`:
- `src/modules/<feature>/`: Mỗi domain nghiệp vụ là một module độc lập:
  - `<feature>.module.ts`
  - `<feature>.controller.ts`
  - `<feature>.service.ts`
  - `entities/<entity>.entity.ts` (khi có bảng DB)
  - `dto/*.dto.ts` (validate bằng `class-validator`)
- `src/database/`: `data-source.ts` và `migrations/` (mọi thay đổi schema DB **bắt buộc** dùng TypeORM migration, giữ `synchronize: false`).
- `src/health/`: Healthcheck endpoint (`/health`).
- `src/common/`: Guards, filters, interceptors, decorators **dùng chung từ 2 module trở lên** (chỉ tạo khi có nhu cầu thực tế).

### 2.3. `apps/web` (Next.js App Router + TailwindCSS)
- `src/app/`: Chỉ chứa routes (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`) và route-level UI.
- `src/components/`: UI components dùng lại giữa nhiều trang.
- `src/lib/`: API client, formatters, helpers dùng chung trong web.
- `src/features/<feature>/`: Gom components/hooks/types riêng của một feature lớn khi `src/app/` bắt đầu phình to.
- Không import `next/font/google` nếu môi trường build bị chặn mạng; ưu tiên system font hoặc `next/font/local`.

### 2.4. `apps/mobile` (React Native / Expo)
- Giữ `App.tsx` làm entry gọn gàng.
- Chỉ tạo `src/screens/`, `src/components/`, `src/services/`, `src/navigation/` khi bắt đầu có file thực tế thuộc nhóm đó.

---

## 3. Quy tắc chống tạo thư mục thừa (Anti-Bloat Rules)

1. **Không tạo thư mục rỗng / placeholder**: Tuyệt đối không tạo trước các folder `utils/`, `helpers/`, `hooks/`, `types/`, `services/`, `constants/`, `common/` nếu chưa có file code thực tế bên trong.
2. **Không tạo file chết (Dead Code)**: Mọi file, folder, module mới tạo ra phải được import và sử dụng ngay trong luồng chạy hoặc test của dự án.
3. **Không nhân bản (Duplicate) types**: Không định nghĩa lại cùng một interface/DTO ở cả `api`, `web`, `mobile` — đưa lên `packages/shared`.
4. **Đặt đúng chỗ ngay từ đầu**:
   - Code UI web -> `apps/web`
   - Code UI mobile -> `apps/mobile`
   - Code API / DB / nghiệp vụ backend -> `apps/api`
   - Contract dùng chung -> `packages/shared`
5. **Giới hạn kích thước file & Chia nhỏ Component (300–500 dòng)**:
   - Mỗi file source code chỉ nên dài khoảng **300–500 dòng** (tối đa **500 dòng**).
   - Khi một trang (`page.tsx`), component hoặc module vượt quá ~400 dòng, bắt buộc tách nhỏ theo trách nhiệm (Modal, Drawer, Table/View, API theo domain) vào `src/features/<feature>/` hoặc `src/lib/<domain>/`.
   - Các UI pattern lặp lại từ 2 trang trở lên (tab, phân trang, lưới thông tin chi tiết, bảng dữ liệu...) phải được tách thành component tái sử dụng.

---

## 4. Kiểm tra bắt buộc sau khi thêm/sửa code

Trước khi hoàn tất task hoặc commit, chạy các lệnh kiểm tra tương ứng:
```bash
npm run build       # Build shared, api, web
npm run typecheck   # Typecheck shared & mobile
npm run lint        # Lint api & web
npm run test:api    # Chạy unit tests của api
```

