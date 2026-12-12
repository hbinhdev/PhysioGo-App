# App Start-Up Monorepo

Full-stack application monorepo with:
- **Web Frontend (`apps/web`)**: Next.js (App Router) + TypeScript + TailwindCSS
- **Backend API (`apps/api`)**: NestJS + TypeORM + PostgreSQL
- **Mobile (`apps/mobile`)**: React Native (Expo + TypeScript)
- **Database**: PostgreSQL 16 (via Docker Compose)

## Structure

```text
.
├── apps/
│   ├── api/        # NestJS backend (port 3001)
│   ├── mobile/     # React Native / Expo mobile app
│   └── web/        # Next.js + TailwindCSS web app (port 3000)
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

3. **Run Backend (NestJS):**
   ```bash
   npm run dev:api
   ```

4. **Run Web Frontend (Next.js):**
   ```bash
   npm run dev:web
   ```

5. **Run Mobile (React Native / Expo):**
   ```bash
   npm run dev:mobile
   ```
