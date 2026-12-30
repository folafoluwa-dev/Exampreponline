# Backend dependencies and assumptions

## 1. Confirm these before launch
The API reference does not specify the following. The front end makes the assumption shown; a wrong assumption will make that screen fail or show blanks.

| Item | Assumption in the code | Where |
|---|---|---|
| CSRF header name | `X-CSRF-Token` (set `NEXT_PUBLIC_CSRF_HEADER`) | every write |
| Question option object | `{ label, content, isCorrect }` | question bank, import |
| Exam question object | `{ questionId, order, points }` | CBT administration |
| Availability day values | `MONDAY` … `SUNDAY` | teacher availability |
| Lesson format / delivery mode | only `ONE_TO_ONE` / `ONLINE` | teacher lessons |
| Question publication statuses | `DRAFT, IN_REVIEW, APPROVED, REJECTED, PUBLISHED, ARCHIVED` | question bank filters and actions |
| Fields of responses typed `object` or `Array<object>` | likely names, read defensively | many screens (see API_MAPPING.md) |
| Teacher document types | `IDENTITY`, `QUALIFICATION` offered as suggestions | teacher verification |
| Badge criteria, plan features, reward milestones | edited as JSON; the server validates | admin |
| Content licence status, comment report status, gamification job name | typed in by the administrator | admin |

## 2. Missing functionality
These screens state the gap instead of showing invented data or inactive-looking forms. Paths below are proposals, not existing endpoints.

| Area | Proposed contract |
|---|---|
| Contact form | `POST /contact { name, email, subject, message }` |
| In-app notifications and preferences | `GET /notifications`, `PATCH /notifications/:id/read`, `GET/PATCH /users/me/notification-preferences` |
| Admin announcements | `GET/POST /admin/announcements`, `PATCH /:id`, `POST /:id/send`, status `DRAFT/QUEUED/SENT/FAILED` |
| Teacher earnings and payouts | `GET /teachers/me/earnings`, `GET /admin/teacher-earnings`, `POST /admin/teacher-earnings/payouts` |
| Teacher's student list | `GET /teachers/me/students` |
| Audit logs | `GET /admin/audit-logs?page&limit&actorId&action&from&to` |
| Platform settings | `GET/PATCH /admin/settings` |
| Staff roles and permissions | `GET/POST/PATCH /admin/roles`, `GET /admin/permissions`, `PUT /admin/roles/:slug/permissions` |
| Reports and exports | `GET /admin/reports/examinations`, `/users`, `/:name/export` |
| Admin activity and alerts | `GET /admin/activity`, `GET /admin/alerts` |
| All CBT examinations and attempts for admins | `GET /admin/cbt-exams`, `GET /admin/cbt-exams/:id/attempts` |
| Past-paper records | `GET/POST/PATCH /admin/past-papers`, `POST /:id/publish` |
| Public blog comments | `GET /blog/:postId/comments` |
| Institutions | `GET /institutions`, `institutionId` filter on subjects and CBT exams |
| Profile photo and academic details | `avatarMediaId` and academic fields on `PATCH /users/me` |

## 3. Content still needed from you
- Privacy policy and terms text (`lib/legal.ts` is deliberately empty).
- Approval of the draft FAQ answers (`lib/faq.ts`).
- Official contact details (`.env`).
- Review of the examination descriptions (`lib/exams.ts`).
