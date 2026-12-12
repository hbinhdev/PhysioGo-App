# App Start-Up Monorepo

Production-ready full-stack monorepo with:
- **Web Frontend (`apps/web`)**: Next.js (App Router, `output: "standalone"`) + TypeScript + TailwindCSS
- **Backend API (`apps/api`)**: NestJS + TypeORM (migrations) + PostgreSQL + Helmet + Throttler + ValidationPipe + `/health`
- **Mobile (`apps/mobile`)**: React Native (Expo + TypeScript + `eas.json`)
- **Shared (`packages/shared`)**: Shared TypeScript types (`@app/shared`)
- **Database**: PostgreSQL 16 (via Docker Compose)
- **CI/CD**: GitHub Actions (`.github/workflows/ci.yml`) & multi-stage Dockerfiles

## Structure

```text
.
├── .github/workflows/ci.yml
├── apps/
│   ├── api/        # NestJS backend (port 3001, prefix /api/v1, /health)
│   ├── mobile/     # React Native / Expo mobile app
│   └── web/        # Next.js + TailwindCSS web app (port 3000)
├── packages/
│   └── shared/     # Shared types & contracts (@app/shared)
├── docker-compose.yml
├── .env.example
└── package.json
```

## Quick Start

1. **Copy environment variables:**
   ```bash
   cp .env.example .env
   ```

2. **Start PostgreSQL:**
   ```bash
   npm run db:up
   ```

3. **Build shared package:**
   ```bash
   npm run build:shared
   ```

4. **Run apps in development:**
   - Backend: `npm run dev:api`
   - Web: `npm run dev:web`
   - Mobile: `npm run dev:mobile`

## Verification

- Build all: `npm run build`
- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- API Tests: `npm run test:api`
