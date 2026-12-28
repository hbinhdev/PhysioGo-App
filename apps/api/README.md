<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. To connect it, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It writes the app key and secret into `.env` and makes every `nest start` script (`start`, `start:dev`, `start:debug`) load it. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand: create an application and an API key at [observe.nestjs.com](https://observe.nestjs.com), and set the pair as `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment the app runs in.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

## Authentication
Run npm run build:shared, npm run build:api and npm run migration:run -w api from repository root. Configure apps/api/.env (ignored). Set ACCESS_TOKEN_SECRET to a unique random 48-byte base64url key. Use NODE_ENV=production and explicit HTTPS CORS_ORIGIN values separated by commas without spaces. Deploy web and API same-site. Set API_PORT=8080 locally. Forward the real client address only through a trusted proxy and enforce shared rate limits at the edge for multiple instances.
Set ADMIN_EMAIL and ADMIN_PASSWORD (12–128 characters) temporarily in the process environment, run npm run admin:create -w api once, then unset both. Never commit credentials.
Use credentials: include on fetch, Origin from the browser and X-CSRF: 1 on writes. Prefix /api/v1/auth. POST login {email,password}, GET me, POST refresh once on 401 (serialize across tabs), POST logout, POST password {currentPassword,newPassword}. Access lasts up to 24 hours, refresh rotates within seven days from login. Reuse revokes the session. Protected routes require an active session by default. Use @Roles for narrower permissions and check record ownership in domain services.
For local verification run npm run test:auth -w api after migration and build. The test creates and cleans temporary users.

Email OTP is mandatory. Configure SMTP_SERVICE=gmail, SMTP_HOST=smtp.gmail.com, SMTP_PORT=587 (STARTTLS), SMTP_MAIL and SMTP_PASSWORD (Google app password) in apps/api/.env. Restart after changing credentials. POST login returns 202 with challengeId and no cookies. POST verify-otp with {challengeId,code} (six digits as a string) within five minutes. After five mistakes request a new code. Resend by repeating login after 60 seconds. Only verification sets cookies.

## Admin accounts
Use /api/v1/admin with ADMIN cookies and the same CSRF headers as auth. The former /auth/staff routes are removed. The migration maps OWNER to ADMIN and stops if legacy staff require manual classification. Run on a backup first outside local development.

| Method | Path | Inputs |
| --- | --- | --- |
| GET | /users | page, limit (1–100), role, status, search (email), sortBy (email or createdAt), sortOrder (ASC or DESC) |
| GET | /admins | Same as users with fixed ADMIN role |
| POST | /admins | email and password (12–128 characters) |
| GET | /users/:id | Current account status |
| GET | /users/:id/sessions | Active sessions only |
| GET | /users/:id/activity | Audit records targeting this user |
| POST | /users/:id/suspend | reason and suspendedUntil (future ISO date with offset) |
| POST | /users/:id/ban | reason |
| POST | /users/:id/reactivate | reason |
| POST | /users/:id/revoke-sessions | reason |
| GET | /audit-logs | Optional targetId, actorId and action |
| GET | /audit-logs/:id | Single event |

Lists return success, data and meta (page, limit, totalItems, totalPages). All writes to admin accounts require a login OTP verified within five minutes. On 403 RECENT_OTP_REQUIRED sign in again. Refresh does not extend this window. Self-locking is forbidden. Account actions invalidate all sessions and pending login codes. Temporary suspensions expire automatically at read time. Audit history covers these management actions only.

## Sprint 2 – Admin provider verification
All routes below use /api/v1/admin, ADMIN session cookies, Origin and X-CSRF: 1 for writes. No public registration. Run migrations after build, then npm run test:auth -w api locally with mocked email.

1. GET /specialties or POST /specialties with name and requiresCertificate. Four initial examples are configuration defaults for the pilot.
2. POST /provider-accounts with email and password (12–128 characters) creates only a PROVIDER. For an existing active PROVIDER account skip this step.
3. POST /providers with userId, displayName, type (BUSINESS or INDIVIDUAL), specialtyIds (non-empty UUID array). One profile per user. Save provider.id and application.id separately.
4. POST /provider-applications/:id/documents as multipart with file, version, kind, optional expiresAt (ISO with timezone), and specialtyId for CERTIFICATE only. JPEG, PNG or PDF up to 5 MiB. Repeat files (1–5 parts) to append documents of one kind and specialty. Use file with replaceDocumentId to replace one. Legacy file alone replaces the only match or creates a new document if none exists. Multiple matches require an explicit ID. Use either file or files. Response includes documentIds and the first documentId. DELETE /provider-documents/:id?version=N removes one document. Each successful request increments application version once. BUSINESS requires BUSINESS_LICENSE. INDIVIDUAL requires IDENTITY_FRONT and IDENTITY_BACK. Each specialty flagged requiresCertificate needs separate evidence.
5. POST /provider-applications/:id/submit with version. Then POST /provider-applications/:id/start-review with the new version. The claiming admin handles the review. Use application.version for every application and document change. Refresh on 409.
6. GET /providers/:id/documents for metadata. POST /provider-documents/:id/access downloads the private file as an attachment and records access. POST /provider-documents/:id/approve with version or /reject with version and reason.
7. POST /provider-applications/:id/approve with version, approvedSpecialtyIds and optional internalNote. All current documents must be approved and valid. Alternatively POST /reject with version and reason or /request-update with version, reason and requiredDocuments (kind array). Replace rejected or requested documents before submitting again.
8. POST /provider-applications/:id/reopen with version and reason to reopen an approved or assigned review. An active provider pauses and previously approved documents require review again. Existing suspensions persist.
9. POST /providers/:id/suspend or /reactivate uses provider.version and reason. These affect operations independently of the user login. Recheck eligibility before allowing bookings. An expired approved document blocks eligibility until renewed.

GET /providers and /provider-applications support search, type, operation, status, limit and after. Both return data with nested application and meta.nextCursor (provider UUID). The application queue excludes drafts. GET /providers/:id and /provider-applications/:id return combined detail. GET /provider-applications/:id/history and /providers/:id/notifications support cursor pagination. Sort history by version for chronology. Decisions write unread in-app notices transactionally, without private notes or automatic mail. Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in apps/api/.env. New JPEG and PNG uploads use authenticated Cloudinary assets. The API proxies signed reads. PDFs and legacy inline files remain in PostgreSQL. New replacements and deletions keep history metadata, clear inline bytes and queue Cloudinary removal at commit. Failed removals retry every minute. Back up both stores. Signature checks do not scan for malware. Configure private database backups and a document retention policy before collecting real identity documents.

## Sprint 3 – Admin bookings

All routes below require ADMIN under /api/v1/admin. Run the API build and migration:run first. PostgreSQL needs btree_gist. Send the same authenticated cookie and write headers as the other admin endpoints.

- POST /booking-shifts with providerId, specialtyId, staff, bed, start, end, duration, buffer and price. Use an active approved provider and approved specialty. Price is whole VND. Duration and cleanup buffer are minutes. Staff and bed codes are stable within a provider (uppercase letters, digits, underscore, hyphen). Enter working windows of at most 24 hours, split around breaks and leave. PATCH /booking-shifts/:id/close stops new bookings without cancelling existing appointments.
- GET /booking-shifts, /availability and /bookings take providerId and date (YYYY-MM-DD in UTC+7), optional staff and specialtyId. Availability returns start times spaced by duration plus buffer. Use ISO timestamps including time zone. Occupancy includes the buffer and excludes the right endpoint.
- POST /bookings with shiftId, start from availability, customerId, source (COUNTER or ONLINE) and requestId (UUID v4 per action). Repeat the same payload and key for retries. The server saves the quoted price. On conflict refresh availability.
- GET /bookings/:id includes event history. PATCH /bookings/:id/reschedule with version, shiftId and start keeps provider, specialty, price and duration. PATCH /bookings/:id/cancel with version and reason frees the slot. Only confirmed bookings can move or cancel.
- POST /bookings/:id/events with version and status. From the scheduled start CONFIRMED can become NO_SHOW or IN_PROGRESS. Only IN_PROGRESS can become COMPLETED. Use the latest returned version.
