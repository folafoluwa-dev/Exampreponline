# ExamPrepOnline API

Backend API for ExamPrepOnline, built with NestJS, TypeScript, Prisma and PostgreSQL.

## Tech stack

- **Framework:** NestJS (Express platform)
- **Language:** TypeScript
- **Package manager / runtime:** Bun
- **Configuration:** `@nestjs/config` with Zod environment validation
- **Database:** PostgreSQL via Prisma ORM (`@prisma/adapter-pg`)
- **Auth:** JWT access tokens + rotating opaque refresh tokens, HttpOnly cookies, signed double-submit CSRF, Argon2id password hashing
- **Validation / docs:** `class-validator` DTOs + Swagger UI at `/api/docs`
- **Testing:** Jest + ts-jest + Supertest
- **Linting / formatting:** ESLint (flat config) + Prettier

## Requirements

- Bun 1.5 or newer
- Node.js 24.9 or newer (required to run Jest against ESM-only NestJS packages)
- PostgreSQL

## Getting started

1. Install dependencies:

```bash
bun install
```

2. Create your local environment file:

```powershell
Copy-Item .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

3. Update the placeholders in `.env` (`DATABASE_URL`, `JWT_ACCESS_SECRET`, `CSRF_SECRET` and any optional settings). Never commit `.env`.

4. Generate the Prisma client:

```bash
bun run prisma:generate
```

5. Apply migrations without resetting data:

```bash
bun run prisma:migrate:deploy
```

6. Seed RBAC roles/permissions and the default examination types (`JAMB`, `WAEC`, `NECO`, `POST-UTME`):

```bash
bun run prisma:seed
```

7. Start the development server:

```bash
bun run start:dev
```

### Creating the first super administrator

There are no default admin credentials. Provide the `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME` and `ADMIN_LAST_NAME` environment variables, then run:

```bash
bun run auth:create-admin
```

The script safely upserts an active `ADMIN` account, assigns the `super_admin` role and seeds RBAC data.

## URLs

| Service      | URL                                   |
| ------------ | ------------------------------------- |
| API base     | `http://localhost:3000/api/v1`        |
| Health check | `http://localhost:3000/api/v1/health` |
| Swagger docs | `http://localhost:3000/api/docs`      |

## Environment variables

| Variable                       | Default                  | Description                                                         |
| ------------------------------ | ------------------------ | ------------------------------------------------------------------- |
| `NODE_ENV`                     | `development`            | Runtime environment (`development`, `test`, `production`)           |
| `PORT`                         | `3000`                   | HTTP port                                                           |
| `API_PREFIX`                   | `api/v1`                 | Global route prefix                                                 |
| `CORS_ORIGIN`                  | `http://localhost:3000`  | Comma-separated allowed CORS origins                                |
| `DATABASE_URL`                 | _(required)_             | PostgreSQL connection string                                        |
| `JWT_ACCESS_SECRET`            | _(required, >=32 chars)_ | HMAC secret for access tokens                                       |
| `CSRF_SECRET`                  | _(required, >=32 chars)_ | HMAC secret for CSRF tokens                                         |
| `JWT_ACCESS_TTL_SECONDS`       | `900`                    | Access token lifetime                                               |
| `REFRESH_TOKEN_TTL_DAYS`       | `30`                     | Refresh token lifetime                                              |
| `EMAIL_VERIFICATION_TTL_HOURS` | `24`                     | Email verification token lifetime                                   |
| `PASSWORD_RESET_TTL_MINUTES`   | `30`                     | Password reset token lifetime                                       |
| `JWT_ISSUER`                   | `examprep-api`           | Access token issuer                                                 |
| `JWT_AUDIENCE`                 | `examprep-web`           | Access token audience                                               |
| `COOKIE_SAME_SITE`             | `lax`                    | Cookie SameSite (`lax`, `strict`, `none`)                           |
| `COOKIE_DOMAIN`                | _(unset)_                | Optional cookie domain                                              |
| `MEDIA_STORAGE_ROOT`           | `storage/media`          | Local media storage directory (relative to process cwd or absolute) |
| `MEDIA_BUCKET`                 | `default`                | Logical bucket name stored in media metadata                        |
| `MEDIA_MAX_UPLOAD_BYTES`       | `10485760` (10 MB)       | Maximum upload size (1 KB - 50 MB)                                  |
| `REDIS_URL`                    | `redis://127.0.0.1:6379` | Redis connection URL used by BullMQ queues (extraction and gamification) |
| `GAMIFICATION_SCHEDULERS_ENABLED` | `true`                | Set to `false` to skip registering repeatable gamification jobs (useful for tests or single scheduler deployments) |

Startup fails fast with a clear message if required configuration is missing or invalid. Phase 11 background jobs require a reachable Redis instance; see the Phase 11 section for queue and scheduler details.

## AI past-question scanning and extraction

Phase 6 adds `ScanSourcesModule`, `ExtractionJobsModule`, `AiExtractionModule`, `ExtractionReviewModule`, and `ExtractionQueueModule`. Source bytes use the existing private media storage; PostgreSQL stores only media references, provenance, page text, extraction output and review history.

### Infrastructure and configuration

- Run PostgreSQL and Redis. Redis is used by BullMQ for background page processing. Set `REDIS_URL` to the reachable Redis connection URL (default `redis://127.0.0.1:6379`).
- Set `AI_EXTRACTION_PROVIDER` to `openai-compatible` or `anthropic`, set `AI_EXTRACTION_MODEL` and `AI_EXTRACTION_API_KEY`, and optionally override `AI_EXTRACTION_BASE_URL`. For Anthropic, use `AI_EXTRACTION_BASE_URL=https://api.anthropic.com/v1`.
- `AI_EXTRACTION_TIMEOUT_MS` controls the provider request timeout. The API starts without an AI key, but extraction requests return a safe configuration error until one is supplied.
- The HTTP provider adapter sends each rendered PDF page or uploaded image to the configured model and validates the JSON response. Automated tests use mocked responses and make no paid provider calls.

After setting the environment variables, install dependencies, validate and generate Prisma, then apply the additive migration using the normal deployment workflow:

```bash
bun install
bun run prisma:validate
bun run prisma:generate
bun run prisma:migrate:deploy
```

This migration adds nullable provenance fields for existing scans, page/order and passage data, retry linkage, and multi-topic join tables. It does not reset or delete records.

### Source and review workflow

1. An admin records a source authorization attestation at `POST /api/v1/admin/scans/authorizations`.
2. Upload a licensed PDF, JPG or PNG to `POST /api/v1/admin/scans` with examination type, subject, year and authorization ID. File signatures, MIME type, configured size limit and duplicate content hash are checked.
3. Queue extraction with `POST /api/v1/admin/extractions/scans/:sourceId/start`. BullMQ retries transient failures; failed or partial jobs can be retried at `POST /api/v1/admin/extractions/:jobId/retry`.
4. Inspect job/page progress and candidates, edit their content and taxonomy, then explicitly approve or reject. AI output remains in extraction tables until a human calls an approval endpoint. Approval creates the existing question-bank record as published inside the same transaction as the extraction decision and review record.

Admin routes require `UserRole.ADMIN` plus granular `scans:*` or `extractions:*` permissions. Seeded `scan_operator` and `extraction_reviewer` roles cover queue operations and review; `content_admin` and `super_admin` also have access. Original documents require both scan-read and private media-read permission.

### Phase 6 endpoints

| Method  | Path                                         | Permission                                |
| ------- | -------------------------------------------- | ----------------------------------------- |
| `POST`  | `/admin/scans/authorizations`                | `scans:create`                            |
| `POST`  | `/admin/scans`                               | `scans:create`                            |
| `GET`   | `/admin/scans`                               | `scans:read`                              |
| `GET`   | `/admin/scans/:id`                           | `scans:read`                              |
| `GET`   | `/admin/scans/:id/pages/:pageNumber`         | `scans:read`, `media:read`                |
| `POST`  | `/admin/extractions/scans/:sourceId/start`   | `extractions:start`, `scans:read`         |
| `GET`   | `/admin/extractions`                         | `extractions:read`                        |
| `GET`   | `/admin/extractions/:id`                     | `extractions:read`                        |
| `GET`   | `/admin/extractions/:id/questions`           | `extractions:read`                        |
| `POST`  | `/admin/extractions/:id/retry`               | `extractions:start`                       |
| `GET`   | `/admin/extractions/questions/:id`           | `extractions:read`                        |
| `PATCH` | `/admin/extractions/questions/:id`           | `extractions:review`                      |
| `POST`  | `/admin/extractions/questions/:id/approve`   | `extractions:approve`                     |
| `POST`  | `/admin/extractions/questions/:id/reject`    | `extractions:review`                      |
| `POST`  | `/admin/extractions/questions/:id/reprocess` | `extractions:review`, `extractions:start` |
| `POST`  | `/admin/extractions/questions/bulk/approve`  | `extractions:approve`                     |
| `POST`  | `/admin/extractions/questions/bulk/reject`   | `extractions:review`                      |

## Phase 7 student dashboard and learning progress

All Phase 7 routes require an authenticated `STUDENT`; student identity comes only from the session. Plan and bookmark queries are scoped to that user. Analytics only include saved exam results with a submission timestamp. Study activity uses the student's own attempt timestamps and the current plan's task records.

| Method                     | Path                                             | Purpose                                                                                     |
| -------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `GET`                      | `/students/me/dashboard`                         | Summary, recent attempts/results, 30-day activity, bookmarks, active plan and earned badges |
| `GET`                      | `/students/me/analytics`                         | Score totals/trends and performance by exam type, subject and topic                         |
| `GET`                      | `/students/me/recommendations`                   | Rule-based weak-area, published-question and practice-exam suggestions                      |
| `GET`                      | `/students/me/bookmarks`                         | Paginated published bookmarks; filter by `examinationTypeId`, `subjectId`, `topicId`        |
| `POST` / `DELETE`          | `/students/me/bookmarks/:questionId`             | Add/remove the authenticated student's bookmark                                             |
| `GET` / `POST`             | `/students/me/study-plans`                       | List or create an exam goal and target date                                                 |
| `GET` / `PATCH` / `DELETE` | `/students/me/study-plans/:planId`               | Read, edit or delete an owned plan                                                          |
| `POST`                     | `/students/me/study-plans/:planId/tasks`         | Add a dated task with optional subject/topic/subtopic and question goal                     |
| `PATCH` / `DELETE`         | `/students/me/study-plans/:planId/tasks/:taskId` | Update or remove an owned task                                                              |

Study-plan tasks have a unique plan/title/deadline constraint. The additive Phase 7 migration adds an optional target examination type and score to plans plus task titles; existing plans and tasks remain valid. Apply it with `bun run prisma:migrate:deploy` before enabling these endpoints.

Recommendations are deterministic rules based on saved results: subject/topic performance below 65% is used to suggest published questions and active practice exams; score direction compares the latest three results with the prior three and requires six results. No AI provider is used.

## Phase 8 teacher profiles and verification

Teacher accounts can authenticate after email verification so they can complete and resubmit their own applications. Unverified teachers remain hidden from public discovery. Verification files use private media storage; only the uploading teacher and admins with `teachers:review` can retrieve them. A teacher photo is publicly readable only while its profile is verified. Admin review decisions and teacher submissions are recorded in `AuditLog`.

| Method                   | Path                                             | Access                                                                                        |
| ------------------------ | ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `GET`                    | `/teachers`                                      | Public verified list; filter by `subjectId`, `examinationTypeId`, `qualification`, `language` |
| `GET`                    | `/teachers/:id`                                  | Public verified profile only                                                                  |
| `GET` / `POST` / `PATCH` | `/teachers/me`                                   | Authenticated teacher profile and edits                                                       |
| `POST`                   | `/teachers/me/profile-photo`                     | Authenticated teacher; validated image upload                                                 |
| `GET` / `POST`           | `/teachers/me/documents`                         | Authenticated teacher; list or upload private identity/qualification/experience evidence      |
| `GET`                    | `/teachers/me/documents/:documentId/file`        | Owner only; private document download                                                         |
| `DELETE`                 | `/teachers/me/documents/:documentId`             | Owner only; remove a document while pending/rejected                                          |
| `POST`                   | `/teachers/me/verification`                      | Submit or resubmit identity details and documents                                             |
| `GET`                    | `/admin/teachers`                                | Admin with `teachers:review`; filter by verification status and profile fields                |
| `GET`                    | `/admin/teachers/:id`                            | Admin with `teachers:review`; private application details                                     |
| `GET`                    | `/admin/teachers/:id/documents/:documentId/file` | Admin with `teachers:review`; private document stream                                         |
| `PATCH`                  | `/admin/teachers/:id/review`                     | Admin with `teachers:review`; mark under review, request information, approve or reject       |

Approval requires submitted identity details and an identity document. Requesting more information returns the application to pending; teachers must resubmit before another decision. Profile edits that change qualifications or experience invalidate the current verification and require resubmission. Unverified teachers cannot set paid lesson rates. The backend currently has no lesson-offering endpoints; any future lesson publication endpoint must enforce verified status.

The additive Phase 8 migration adds teacher profile fields and the teacher/examination-type join table. Apply it after the Phase 6 and Phase 7 migrations with `bun run prisma:migrate:deploy`. Do not reset the database.

## Authentication and authorization

- Browser clients receive three cookies on login: `access_token` and `refresh_token` are `HttpOnly`; `csrf_token` is readable by JS.
- Cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) must send the `X-CSRF-Token` header matching the `csrf_token` cookie. Bearer tokens are also supported and do not require CSRF headers.
- Refresh tokens are opaque, stored hashed, rotated on every refresh and revoked as a family on reuse detection.
- Admin routes require `UserRole.ADMIN` plus explicit permissions from the RBAC tables. Permissions are default-deny.
- Seeded roles:
  - `super_admin`: all permissions
  - `content_admin`: catalogue, question bank and media management
  - `question_reviewer`: read/review/publish/archive questions
  - `question_editor`: read/create/edit questions and upload/read media
  - `user_admin`, `role_admin`, `support_agent`: user management permissions
- Sensitive admin operations are rate limited and recorded in `AuditLog` with actor, IP and user-agent metadata from the authenticated request.

### Auth endpoints

| Method   | Path                              | Notes                                                   |
| -------- | --------------------------------- | ------------------------------------------------------- |
| `POST`   | `/auth/register`                  | Register a student or teacher                           |
| `POST`   | `/auth/login`                     | Set auth cookies and return CSRF token                  |
| `POST`   | `/auth/refresh`                   | Rotate refresh token (CSRF required)                    |
| `POST`   | `/auth/logout`                    | Revoke current session (CSRF required)                  |
| `GET`    | `/auth/me`                        | Current authenticated user                              |
| `POST`   | `/auth/verify-email`              | Verify email with one-time token                        |
| `POST`   | `/auth/resend-verification`       | Resend verification email                               |
| `POST`   | `/auth/forgot-password`           | Request password reset                                  |
| `POST`   | `/auth/reset-password`            | Reset password with token                               |
| `PATCH`  | `/auth/change-password`           | Change password and revoke all sessions                 |
| `GET`    | `/users/me`                       | Current profile                                         |
| `PATCH`  | `/users/me`                       | Update own profile                                      |
| `DELETE` | `/users/me`                       | Soft-delete own account                                 |
| `GET`    | `/users/me/sessions`              | List active sessions                                    |
| `DELETE` | `/users/me/sessions/:id`          | Revoke a session                                        |
| `POST`   | `/users/admins`                   | Create an admin account (`users:create_admin`)          |
| `GET`    | `/users`, `/users/:id`            | List/get users (`users:read`)                           |
| `PATCH`  | `/users/:id`                      | Update a user (`users:update`)                          |
| `PATCH`  | `/users/:id/status`               | Activate/suspend/disable a user (`users:update_status`) |
| `PATCH`  | `/users/:id/roles`                | Assign staff roles (`users:assign_roles`)               |
| `PATCH`  | `/users/:id/teacher-verification` | Approve/reject teacher verification (`teachers:review`) |

## Academic catalogue

### Public endpoints

| Method | Path                              | Description                                  |
| ------ | --------------------------------- | -------------------------------------------- |
| `GET`  | `/examination-types`              | Active examination types                     |
| `GET`  | `/examination-types/:id`          | Active examination type                      |
| `GET`  | `/subjects`                       | Active subjects (`?examinationTypeId=`)      |
| `GET`  | `/subjects/:id`                   | Active subject with linked examination types |
| `GET`  | `/subjects/:id/topics`            | Active topics for a subject                  |
| `GET`  | `/subjects/:id/examination-types` | Active examination types linked to a subject |
| `GET`  | `/topics`                         | Active topics (`?subjectId=`)                |
| `GET`  | `/topics/:id`                     | Active topic                                 |
| `GET`  | `/topics/:id/subtopics`           | Active subtopics for a topic                 |
| `GET`  | `/subtopics`                      | Active subtopics (`?topicId=`)               |
| `GET`  | `/subtopics/:id`                  | Active subtopic                              |

### Admin catalogue endpoints

All require `UserRole.ADMIN` and the relevant permission (`examination_types:manage`, `subjects:manage`, or `topics:manage`). Deletion is a soft deactivation (`isActive = false`), never a hard delete.

- Examination types: `GET /examination-types/admin`, `GET /examination-types/admin/:id`, `POST /examination-types`, `PATCH /examination-types/:id`, `DELETE /examination-types/:id`
- Subjects: `GET /subjects/admin`, `GET /subjects/admin/:id`, `POST /subjects`, `PATCH /subjects/:id`, `DELETE /subjects/:id`, `POST /subjects/:id/examination-types`, `DELETE /subjects/:id/examination-types/:examinationTypeId`
- Topics: `GET /topics/admin`, `GET /topics/admin/:id`, `POST /topics`, `PATCH /topics/:id`, `DELETE /topics/:id`
- Subtopics: `GET /subtopics/admin`, `GET /subtopics/admin/:id`, `POST /subtopics`, `PATCH /subtopics/:id`, `DELETE /subtopics/:id`

Duplicate slugs/links are rejected with `409`. Invalid parents, mismatched subjects/topics/examination-type links are rejected with `400`.

## Question bank

### Public endpoints (published questions only)

Only questions with `publicationStatus = PUBLISHED`, `deletedAt = null` and an active subject are visible. Public responses never include `isCorrect`, `explanation` or unpublished content. Only `/questions/:id/explanation` returns the explanation, and only for a published question.

| Method | Path                         | Description                                                                                                                                                                    |
| ------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`  | `/questions`                 | Paginated published questions (`page`, `limit` <= 100) with filters: `examinationTypeId`, `subjectId`, `topicId`, `subtopicId`, `year`, `difficulty`, `questionType`, `search` |
| `GET`  | `/questions/search`          | Published text search (`q` required) with the same optional filters/pagination                                                                                                 |
| `GET`  | `/questions/random`          | One random published question matching optional filters                                                                                                                        |
| `GET`  | `/questions/:id`             | Published question without answers                                                                                                                                             |
| `GET`  | `/questions/:id/explanation` | Explanation and optional diagram for a published question                                                                                                                      |

Paginated responses use `{ data, meta: { page, limit, total, totalPages, hasNextPage, hasPreviousPage } }`.

### Admin question endpoints

All require `UserRole.ADMIN`, CSRF for cookie sessions, rate limiting and granular permissions:

- `GET /questions/admin`, `GET /questions/admin/:id` (`questions:read`) - includes drafts/unpublished content, `isCorrect` and explanations.
- `POST /questions` (`questions:create`) - creates a `DRAFT`; supports text, images, multiple choice/true-false/numeric options and an optional explanation.
- `POST /questions/bulk` (`questions:create`) - up to 50 draft questions created in a single all-or-nothing transaction; any invalid question rolls back the batch.
- `PATCH /questions/:id` (`questions:update`) - edits question fields; increments `version`.
- `PUT /questions/:id/options` (`questions:update`) - replaces options with validation; only `QuestionOption` rows change, so `ExamAttemptQuestion`/`ExamAttemptOption` snapshots are never altered.
- `PUT /questions/:id/explanation`, `DELETE /questions/:id/explanation` (`questions:update`).
- `PATCH /questions/:id/status` - dynamic permission based on the target status (`questions:update` for draft/in-review, `questions:review` for approved/rejected, `questions:publish`, `questions:archive`).
- Workflow actions: `POST /questions/:id/submit-review` (`questions:update`), `POST /questions/:id/approve` / `reject` (`questions:review`), `POST /questions/:id/publish` (`questions:publish`), `POST /questions/:id/archive` (`questions:archive`).
- `DELETE /questions/:id` (`questions:archive`) - soft delete (`deletedAt` set, status `ARCHIVED`); rows are preserved.

Question validation includes: subject must exist; optional examination type must be linked to the subject; topic must belong to the subject; subtopic must belong to the topic (and a supplied topic must match the subtopic); past paper must match subject/examination type when provided; media ids must exist and not be deleted; options must have unique labels/content, 2-10 options for choice types, exactly two for true/false, and the correct-answer count required by the question type (single/true-false/numeric require one; multiple choice requires at least one).

## Media

Media bytes are stored by the configured storage provider (currently local disk under `MEDIA_STORAGE_ROOT`); only metadata/references are stored in `MediaAsset`. Uploads validate declared MIME type and file magic bytes (PNG, JPEG, GIF, WEBP, PDF) and enforce `MEDIA_MAX_UPLOAD_BYTES`.

| Method   | Path              | Notes                                                                                                                                                     |
| -------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/media`          | Multipart upload (`file`, optional `altText`), requires `media:upload`; private by default (`publicUrl = null`)                                           |
| `GET`    | `/media/:id`      | Streams the file. Public only when `publicUrl` is set or the media is referenced by a published question; otherwise requires the uploader or `media:read` |
| `GET`    | `/media/:id/meta` | Metadata, requires `media:read`                                                                                                                           |
| `DELETE` | `/media/:id`      | Soft delete, requires `media:delete`                                                                                                                      |

Media files are never served via a public static directory.

## Blog & educational content management (Phase 10)

The blog module uses existing schema models (`BlogPost`, `BlogCategory`, `BlogTag`, `BlogPostTag`, `BlogPostMedia`, `BlogPostView`, `BlogComment`, `BlogCommentReport`), the media module for cover and inline images, and the audit module for publishing/moderation actions. All article content is sanitized with `sanitize-html` to prevent XSS.

### Public endpoints

| Method   | Path                                  | Notes                                                              |
| -------- | ------------------------------------- | ------------------------------------------------------------------ |
| `GET`    | `/api/v1/blog`                        | Published articles with search, category, tag, sort, pagination    |
| `GET`    | `/api/v1/blog/:slug`                  | Published article by slug; records a deduplicated daily view       |
| `GET`    | `/api/v1/blog/:slug/related`          | Related articles by category/tag                                   |
| `POST`   | `/api/v1/blog/:postId/comments`       | Authenticated users comment on published articles                  |
| `PATCH`  | `/api/v1/blog/comments/:commentId`    | Edit your own comment                                              |
| `DELETE` | `/api/v1/blog/comments/:commentId`    | Delete your own comment                                            |
| `POST`   | `/api/v1/blog/comments/:commentId/report` | Report a comment as inappropriate                              |

Only `PUBLISHED` articles (and `SCHEDULED` articles whose time has passed) are publicly accessible. Drafts, scheduled-future articles and archived articles return `404`.

### Admin article endpoints

| Method   | Path                                  | Permission            |
| -------- | ------------------------------------- | --------------------- |
| `GET`    | `/api/v1/admin/blog`                  | `blog:read`           |
| `GET`    | `/api/v1/admin/blog/:id`              | `blog:read`           |
| `POST`   | `/api/v1/admin/blog`                  | `blog:create`         |
| `PATCH`  | `/api/v1/admin/blog/:id`              | `blog:edit_own/all`   |
| `POST`   | `/api/v1/admin/blog/:id/publish`      | `blog:publish`        |
| `POST`   | `/api/v1/admin/blog/:id/schedule`     | `blog:publish`        |
| `POST`   | `/api/v1/admin/blog/:id/unpublish`    | `blog:publish`        |
| `DELETE` | `/api/v1/admin/blog/:id`              | `blog:archive`        |
| `POST`   | `/api/v1/admin/blog/:id/restore`      | `blog:archive`        |
| `GET`    | `/api/v1/admin/blog/analytics`        | `blog:analytics_read` |

Editors with `blog:edit_own` can edit only their own articles; `blog:edit_all` permits editing any article. `super_admin` and `content_admin` receive all blog permissions.

### Admin category endpoints

| Method   | Path                                  | Permission                  |
| -------- | ------------------------------------- | --------------------------- |
| `GET`    | `/api/v1/admin/blog/categories`       | `blog:categories_manage`    |
| `GET`    | `/api/v1/admin/blog/categories/public`| Public: active categories   |
| `POST`   | `/api/v1/admin/blog/categories`       | `blog:categories_manage`    |
| `PATCH`  | `/api/v1/admin/blog/categories/:id`   | `blog:categories_manage`    |
| `DELETE` | `/api/v1/admin/blog/categories/:id`   | `blog:categories_manage`    |

### Admin tag endpoints

| Method   | Path                                  | Permission              |
| -------- | ------------------------------------- | ----------------------- |
| `GET`    | `/api/v1/admin/blog/tags`             | `blog:tags_manage`      |
| `POST`   | `/api/v1/admin/blog/tags`             | `blog:tags_manage`      |
| `PATCH`  | `/api/v1/admin/blog/tags/:id`         | `blog:tags_manage`      |
| `DELETE` | `/api/v1/admin/blog/tags/:id`         | `blog:tags_manage`      |

### Admin comment moderation endpoints

| Method   | Path                                  | Permission                   |
| -------- | ------------------------------------- | ---------------------------- |
| `GET`    | `/api/v1/admin/blog/comments`         | `blog:comments_moderate`     |
| `GET`    | `/api/v1/admin/blog/comments/reports` | `blog:comments_moderate`     |
| `PATCH`  | `/api/v1/admin/blog/comments/:commentId/moderate` | `blog:comments_moderate` |
| `PATCH`  | `/api/v1/admin/blog/comments/reports/:reportId/review` | `blog:comments_moderate` |

Comments start `PENDING`, become visible when moderated `APPROVED`, and are hidden when `REJECTED`/`SPAM`. Reports are deduplicated per reporter/comment.

### Seeded blog roles

- `blog_editor`: read, create, edit own, upload/read media
- `blog_publisher`: editor permissions plus publish/schedule/unpublish
- `blog_moderator`: read and moderate comments/reports
- `content_admin` and `super_admin`: all blog permissions

### Analytics

View counts use `BlogPostView` with a privacy-conscious deduplication key (visitor IP + user-agent hash per UTC day). Repeated refreshes by the same visitor on the same day increment the count once.

## Challenges, gamification and leaderboards (Phase 11)

Phase 11 adds challenges, an immutable points ledger, server-awarded badges, UTC study streaks, privacy-safe leaderboards and background jobs on top of the existing CBT engine and gamification Prisma models (`Challenge`, `ChallengeQuestion`, `ChallengeParticipant`, `Leaderboard`, `LeaderboardEntry`, `PointTransaction`, `Badge`, `UserBadge`, `StudentStatistics`). Apply the additive migration `20261228010000_phase11_gamification` with `bun run prisma:migrate:deploy`; it adds `StudentProfile.leaderboardOptOut` and a unique `(referenceType, referenceId)` constraint on `PointTransaction`. Do not reset the database.

### Behaviour and policies

- **Challenges:** admins create drafts with title, description, instructions, schedule, daily/weekly/custom type, examination type, subject, topics/subtopics, difficulties, explicit questions or selection criteria, duration, participation rules and rewards. Publishing validates the question set, attaches a linked CBT exam at slug `challenge-<challenge-slug>`, snapshots its questions and makes the challenge `SCHEDULED` or `ACTIVE` based on `startsAt`. Students join, start the linked CBT attempt, answer using the existing exam-attempt endpoints and submit through CBT; the server scores the attempt and completes the participant with the graded percentage. Archiving cancels the challenge and closes/soft-deletes its linked exam. Challenge lifecycle transitions run inline on reads and via the `challenge-lifecycle` job.
- **Points:** `PointTransaction` is the append-only source of truth. Balances are computed from ledger sums and kept in sync on `StudentProfile`; each award has a reason, description, timestamp and idempotency reference. Unique references plus PostgreSQL transaction advisory locks prevent duplicate awards for exam attempts, challenge participants, daily streak rewards, streak milestones, performance milestones, badge awards and admin adjustments. Challenge/exam points are computed server-side from configured rewards; clients never submit point amounts.
- **Rewards configuration:** `GET/PATCH /api/v1/admin/gamification/config/rewards` controls practice/CBT exam base points, challenge fallback points, daily streak points, badge-award points, streak milestones and percentage performance milestones. Defaults: 10 practice points, 5 CBT points, 5 daily streak points, 5 badge points, 7/30-day streak milestones (50/200) and 80%/100% performance milestones (20/50).
- **Badges:** admins create, update and deactivate badges without deleting historical awards. Criteria are evaluated server-side after exam/challenge events and by the badge job: `FIRST_EXAM_COMPLETED`, `CONSISTENT_DAILY_PRACTICE`, `HIGH_EXAM_SCORE`, `CHALLENGE_COMPLETION`, `SUBJECT_MASTERY` and `POINTS_THRESHOLD`. Criteria and award points are stored with the badge/award.
- **Streaks:** all streak days use UTC (`00:00` to `24:00` UTC). The qualifying activities are configurable (`EXAM_COMPLETED`, `CHALLENGE_COMPLETED`; both default). Multiple qualifying activities on one UTC day count once and earn the daily streak reward at most once. A gap of more than one UTC day resets the current streak to 1 on the next activity, while `longestStreakDays` is retained. Reads expose current/longest streak, last activity and whether today is active; the hourly maintenance job resets stale current streaks to 0.
- **Leaderboards:** scopes are `daily`, `weekly` (ISO week starting Monday UTC), `monthly`, `all_time` and per-challenge. Scores come from verified ledger sums or completed, server-scored challenge participants only. Only active, non-deleted `STUDENT` accounts above the configured minimum points threshold are eligible; suspended/other-role accounts and students who opt out are excluded. Competition ranking gives equal scores the same rank and skips subsequent ranks (1, 1, 3); challenge ties are deterministically ordered but retain equal rank. Public entries expose only first name + last initial, optional avatar URL, score and rank (no email/user ID). Students can opt out/in via their privacy endpoint, which refreshes persisted challenge leaderboards.
- **Auditing:** admin mutations, manual point adjustments, leaderboard recalculation, manual jobs and challenge/badge changes are written to `AuditLog`.

### Student endpoints (`/api/v1/students/me/gamification`)

All require an authenticated `STUDENT`; state-changing routes require CSRF protection for cookie sessions.

| Method | Path | Purpose |
| ------ | ---- | ------- |
| `GET` | `/points` | Ledger-derived balance, earned/deducted totals and paginated immutable history (`reason` filter supported) |
| `GET` | `/badges` | Badges earned by the authenticated student |
| `GET` | `/streaks` | Current/longest UTC streak, last activity, today status and qualifying activities |
| `GET` | `/challenges` | Browse active/upcoming/completed challenges (`status`, `search`, pagination) |
| `GET` | `/challenges/:id` | Instructions, rewards, participation state, progress and latest attempt |
| `POST` | `/challenges/:id/join` | Join an eligible challenge (idempotent for existing participants) |
| `POST` | `/challenges/:id/start` | Start the linked CBT attempt and mark participation active |
| `POST` | `/challenges/:id/complete` | Complete from a submitted, server-scored attempt ID |
| `GET` | `/challenges/:id/result` | Challenge result, scoring breakdown and awarded points/badges |
| `GET` | `/rankings` | Personal daily/weekly/monthly/all-time and challenge rankings plus privacy state |
| `GET` / `PATCH` | `/privacy` | Read or set `leaderboardOptOut` |

### Public/authenticated leaderboard endpoints

Optional authentication is used to populate `isCurrentUser`/`currentUser` safely.

| Method | Path | Notes |
| ------ | ---- | ----- |
| `GET` | `/api/v1/leaderboards` | `scope=daily\|weekly\|monthly\|all_time\|challenge`; `challengeId` required for `scope=challenge`; optional `page`, `limit` |
| `GET` | `/api/v1/leaderboards/challenges/:challengeId` | Challenge-specific leaderboard with score, correct count, time spent and completion time |

### Admin endpoints (`/api/v1/admin/gamification`)

All require `UserRole.ADMIN` plus the stated granular permission; browser mutations require CSRF. Seeded roles: `gamification_admin` has all seven gamification permissions (plus media upload/read), and `challenge_admin` has challenge read/manage/publish plus reporting read. `super_admin` has all permissions.

| Method | Path | Permission |
| ------ | ---- | ---------- |
| `GET` | `/challenges` | `gamification:challenges_read` |
| `POST` | `/challenges` | `gamification:challenges_manage` |
| `GET` | `/challenges/:id` | `gamification:challenges_read` |
| `GET` | `/challenges/:id/leaderboard` | `gamification:challenges_read` |
| `GET` | `/challenges/:id/participants` | `gamification:challenges_read` |
| `PATCH` | `/challenges/:id` | `gamification:challenges_manage` |
| `POST` | `/challenges/:id/questions` | `gamification:challenges_manage` |
| `POST` | `/challenges/:id/publish` | `gamification:challenges_publish` |
| `POST` | `/challenges/:id/archive` | `gamification:challenges_publish` |
| `GET` | `/badges` | `gamification:badges_manage` |
| `POST` | `/badges` | `gamification:badges_manage` |
| `PATCH` | `/badges/:id` | `gamification:badges_manage` |
| `DELETE` | `/badges/:id` | `gamification:badges_manage` (deactivates, preserves awards) |
| `GET` / `PATCH` | `/config/rewards` | `gamification:rewards_manage` |
| `GET` / `PATCH` | `/config/rules` | `gamification:rewards_manage` |
| `GET` / `PATCH` | `/config/leaderboard` | `gamification:leaderboards_manage` |
| `POST` | `/points/adjust` | `gamification:rewards_manage` (idempotent with optional `idempotencyKey`) |
| `GET` | `/points/transactions` | `gamification:reporting_read` |
| `GET` | `/reports` | `gamification:reporting_read` |
| `GET` | `/leaderboards` | `gamification:leaderboards_manage` |
| `POST` | `/leaderboards/recalculate` | `gamification:leaderboards_manage` |
| `POST` | `/jobs/run` | `gamification:leaderboards_manage` (manual idempotent job execution) |

### Background jobs and infrastructure

Gamification jobs use the BullMQ `gamification` queue on Redis configured by `REDIS_URL` (default `redis://127.0.0.1:6379`). On startup the module registers four idempotent repeatable jobs with `attempts: 3` and exponential backoff (5-second base delay): `challenge-lifecycle` every 5 minutes, `streak-maintenance` hourly, `badge-evaluation` every 15 minutes and `leaderboard-recalculation` every 10 minutes. Failed jobs log retry/exhaustion context; service operations are safe to retry, and `POST /api/v1/admin/gamification/jobs/run` exposes synchronous execution for operations/tests. Set `GAMIFICATION_SCHEDULERS_ENABLED=false` to skip repeatable scheduler registration (for example in tests or when only one process should schedule jobs). Redis is required for queue processing; PostgreSQL remains the source of truth. Swagger documents all Phase 11 DTOs and routes at `/api/docs`.

## Scripts

| Command                         | Purpose                                                          |
| ------------------------------- | ---------------------------------------------------------------- |
| `bun run build`                 | Compile the application into `dist/`                             |
| `bun run start`                 | Start the compiled NestJS application                            |
| `bun run start:dev`             | Start in watch mode                                              |
| `bun run start:debug`           | Start in watch + debug mode                                      |
| `bun run start:prod`            | Run `node dist/main`                                             |
| `bun run lint`                  | Run ESLint                                                       |
| `bun run lint:fix`              | Run ESLint and apply automatic fixes                             |
| `bun run format`                | Format source and test files with Prettier                       |
| `bun run format:check`          | Check formatting without writing changes                         |
| `bun run test`                  | Run unit tests                                                   |
| `bun run test:watch`            | Run unit tests in watch mode                                     |
| `bun run test:cov`              | Run unit tests with coverage                                     |
| `bun run test:e2e`              | Run end-to-end tests                                             |
| `bun run prisma:generate`       | Generate the Prisma client                                       |
| `bun run prisma:validate`       | Validate the Prisma schema                                       |
| `bun run prisma:format`         | Format the Prisma schema                                         |
| `bun run prisma:migrate`        | Create/apply development migrations                              |
| `bun run prisma:migrate:deploy` | Apply existing migrations                                        |
| `bun run prisma:migrate:status` | Check migration status                                           |
| `bun run prisma:seed`           | Seed RBAC roles/permissions and default examination types        |
| `bun run auth:create-admin`     | Bootstrap/update a `super_admin` account from `ADMIN_*` env vars |
| `bun run prisma:studio`         | Open Prisma Studio                                               |

## Online lessons and bookings (Phase 9)

The lesson module uses the existing teacher profiles, subject/topic catalogue, availability records, `Lesson`, `LessonBooking`, `LessonReview`, and `Payment` models. Lesson times require an explicit UTC offset and are stored as PostgreSQL `timestamptz`. Weekly availability is interpreted in each availability row's IANA timezone. Teachers manage availability through `PATCH /api/v1/teachers/me` using the existing `availability` field.

Teachers create lesson offerings under `/api/v1/teachers/me/lessons`. They may save drafts before verification; publishing requires a verified teacher profile and at least one active availability row. Public discovery only returns published lessons belonging to verified teachers. Online meeting URLs are stored on bookings and returned to the teacher, or to the student during the 30 minutes before through four hours after a confirmed booking's time.

Students create bookings with `POST /api/v1/bookings` and an `Idempotency-Key` header. Free bookings become pending teacher approval or confirmed according to the offering. Paid bookings create a pending `Payment` record and remain `PENDING_PAYMENT`; no payment is treated as successful based on client input. The backend currently has no configured payment-provider verifier or lesson-payment webhook. A trusted payment adapter must call `LessonsService.recordVerifiedLessonPayment` only after provider signature, amount and currency verification, or `recordFailedLessonPayment` for a verified failure/expiry. It can call `recordRefundedLessonPayment` after the provider confirms a refund. These hooks are not exposed as HTTP and no provider credentials are collected. Paid bookings cannot be confirmed until this server-side integration exists. Refund initiation and reconciliation also need a trusted adapter; cancelling a paid confirmed lesson does not fabricate a refund.

Booking creation, acceptance and rescheduling serialize on a PostgreSQL transaction advisory lock for the teacher profile, then check availability, capacity and overlapping bookings. Unique booking and idempotency constraints protect retries. Expired pending-payment bookings stop occupying capacity on the next booking request; background expiry is not configured. Reviews require a completed booking, are unique per booking and remain hidden until staff with `lessons:moderate` publishes them.

No extra infrastructure is required beyond PostgreSQL. Apply the new migration with `npm run prisma:migrate:deploy` after reviewing the SQL and confirming the target environment. The migration was added but not applied as part of this implementation. No payment-provider environment variables are required until a provider integration is configured.

Primary endpoints:

- Public: `GET /api/v1/lessons`, `GET /api/v1/lessons/:id`, `GET /api/v1/lessons/:id/reviews`
- Teacher offerings: `GET|POST /api/v1/teachers/me/lessons`, `GET|PATCH|DELETE /api/v1/teachers/me/lessons/:id`, `POST /api/v1/teachers/me/lessons/:id/publish`, `POST /api/v1/teachers/me/lessons/:id/unpublish`
- Student bookings: `POST|GET /api/v1/bookings`, `GET /api/v1/bookings/:id`, `POST /api/v1/bookings/:id/cancel`, `POST /api/v1/bookings/:id/reschedule`
- Teacher bookings: `GET /api/v1/teachers/me/bookings`, `GET /api/v1/teachers/me/bookings/:id`, `PATCH /api/v1/teachers/me/bookings/:id/decision`, `PATCH /api/v1/teachers/me/bookings/:id/complete`, `PATCH /api/v1/teachers/me/bookings/:id/cancel`, `PATCH /api/v1/teachers/me/bookings/:id/meeting`
- Admin: `GET /api/v1/admin/lessons`, `PATCH /api/v1/admin/lessons/:id/status`, `PATCH /api/v1/admin/lessons/:id/reviews/:reviewId`
- Reviews: `POST /api/v1/lessons/:id/reviews`

State-changing browser requests follow the existing cookie-authentication CSRF rules. Swagger documents request DTOs and security requirements at `/api/docs`.

## Testing

- Unit tests (`bun run test`) cover auth helpers, configuration validation, question option rules and media file validation.
- End-to-end tests (`bun run test:e2e`) run against the PostgreSQL database configured in `.env`. They create uniquely prefixed rows and clean only their own data; they never reset or drop the database. Run `bun run prisma:migrate:deploy` and `bun run prisma:seed` first.
- `test/academic-catalogue.e2e-spec.ts` covers Phase 4: public catalogue, student/admin access control, admin CRUD, unpublished-question visibility, hidden answers/explanations, invalid relationship rejection, pagination/filters/search, duplicate prevention, transactional bulk creation, snapshot immutability and media validation/privacy.
- `test/blog.e2e-spec.ts` covers Phase 10: article CRUD, draft/published/scheduled visibility, slug uniqueness, category/tag filtering, search/pagination, comments and moderation, XSS sanitization, permissions and view-count deduplication.
- `test/gamification.e2e-spec.ts` covers Phase 11: admin challenge CRUD/publish/archive, student participation and completion through CBT scoring, ledger idempotency, badge eligibility and awarding, UTC streak calculations/maintenance, leaderboard ties/privacy/eligibility, granular permissions, and idempotent background/manual jobs. Run with `bun run test:e2e -- test/gamification.e2e-spec.ts --runInBand`; it sets `GAMIFICATION_SCHEDULERS_ENABLED=false` and requires PostgreSQL, Redis and the Phase 11 migration.

## Project structure

```text
prisma/
  schema.prisma            # Database models and enums
  migrations/              # Applied SQL migrations
  seed.ts                  # RBAC + examination type seed
  create-admin.ts          # Safe super-admin bootstrap script
src/
  config/                  # Typed configuration + Zod env validation
  common/
    decorators/            # CurrentUser, Roles, RequirePermissions, ApiAuth, SkipCsrf
    guards/                # JWT, optional JWT, Roles, Permissions, CSRF
    interfaces/            # AuthenticatedUser and token payload types
    utils/                 # Pagination, slug, DTO transforms, user projection, request metadata
  modules/
    audit/                 # AuditLog writer
    auth/                  # Auth endpoints, JWT strategy, cookies, CSRF, argon2, RBAC seed
    users/                 # Profile, sessions, admin user management
    examination-types/     # Catalogue module + default seed
    subjects/              # Subjects + exam-type associations
    topics/                # Topics
    subtopics/             # Subtopics
    questions/             # Question bank, options, explanations, workflow
    media/                 # Validated local media storage metadata + streaming
    teachers/              # Teacher profiles, verification documents and admin review
    lessons/               # Verified-teacher lesson offerings, bookings, payment hooks and reviews
    blog/                  # Articles, categories, tags, comments, moderation, analytics
    gamification/          # Challenges, points ledger, badges, streaks, leaderboards and jobs
    student-dashboard/     # Student dashboard, analytics, bookmarks, study plans and recommendations
    health/                # Health check
  prisma/                  # Global Prisma module/service with pg adapter
  app.module.ts            # Root module
  main.ts                  # Entry point
  setup-app.ts             # Global prefix, CORS, cookies, ValidationPipe, Swagger
test/
  auth.e2e-spec.ts
  academic-catalogue.e2e-spec.ts
  blog.e2e-spec.ts
  gamification.e2e-spec.ts
  app.e2e-spec.ts
  jest-e2e.json
```

## Notification delivery foundation

The internal NotificationsService creates in-app records using a per-user event key. Pass email: true to request an email and optionally sendAt to schedule its email delivery. In-app records are created immediately. Callers must use stable event keys. The outbox polls pending email deliveries every 30 seconds and uses BullMQ with Redis for retries. SENT means provider acceptance, not delivery to the recipient.

Set REDIS_URL to the Redis instance used by the existing BullMQ infrastructure. EMAIL_PROVIDER=development uses a no-send development sink. Production requires EMAIL_PROVIDER=resend, RESEND_API_KEY and EMAIL_FROM. Configure and verify the sender domain in Resend before enabling delivery. See the [Resend email API](https://resend.com/docs/api-reference/emails/send-email). The development sink simulates acceptance and never sends mail.

Apply the additive notification migration through the normal deployment migration process and regenerate Prisma Client before starting the application. No migration is applied automatically by this feature.

This foundation does not yet expose notification APIs, preferences, announcements, marketing consent or domain event integrations. Do not enable marketing email through this internal service.

## Platform analytics foundation

PlatformAnalyticsService provides internal overview, recent activity and paginated UTC registration trends. Date ranges are half-open and limited to 366 days. The overview compares the selected range with the immediately preceding range of equal length. Snapshot counts reflect current stored states rather than historical states. Registration counts exclude deleted accounts. Exam averages use stored result percentages.

Payment totals include verified successful and refunded transactions and are grouped by currency. Refunds are grouped by processing date and currency. Accrued commissions use non-cancelled earning records created in the period. These figures describe different accounting events and should not be added together as revenue.

The analytics module has no public routes. Administrative APIs and access management remain unimplemented.

## API reference

See the [API reference](README-API.md) for routes, request examples, parameters and response types. Regenerate it from the backend directory with `node scripts/generate-api-readme.cjs` after controller or DTO changes.

## Cloudinary profile photos

Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in the backend environment. Apply the additive migration with the normal Prisma deployment process and regenerate the client before starting the backend. The browser never needs the Cloudinary credentials.

POST /api/v1/users/me/avatar accepts a multipart file field named file. JPEG, PNG and WebP images up to 5 MiB are supported. DELETE /api/v1/users/me/avatar removes the current photo. The response includes avatarMediaId and avatarUrl. The student and teacher profile screens use the shared editor.

Cloudinary public_id is stored as MediaAsset.objectKey and secure_url as MediaAsset.publicUrl. Replaced, unreferenced Cloudinary avatars are retired and their deletion is retried in the background. Existing private media and document uploads remain on their current storage provider.
