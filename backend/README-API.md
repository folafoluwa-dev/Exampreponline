# ExamPrepOnline API reference

This reference describes the routes declared by the NestJS controllers. The default base URL is `http://localhost:3000/api/v1`. The port and prefix can be configured in the application environment.

Send JSON with `Content-Type: application/json` unless an endpoint specifies multipart form data. Replace example IDs and values with real values from your environment. Examples are illustrative. Response shapes are inferred from TypeScript and may omit deeper nested fields. Dates are serialized as ISO 8601 strings.

The running Swagger UI is available at `/api/docs`. Routes marked with authentication decorators require an authenticated session. Login uses cookies; consult the running Swagger UI for the applicable request headers.

## Routes

### root

#### POST /api/v1/admin/cbt-exams

create.

Source: `src/modules/cbt/cbt-exams.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `examinationTypeId` (required) — `string`
- `subjectId` (optional) — `string \| undefined`
- `title` (required) — `string`
- `description` (optional) — `string \| undefined`
- `instructions` (optional) — `string \| undefined`
- `mode` (optional) — `AttemptMode \| undefined`
- `durationMinutes` (required) — `number`
- `questionCount` (optional) — `number \| undefined`
- `passMark` (optional) — `number \| undefined`
- `negativeMarkingEnabled` (optional) — `boolean \| undefined`
- `negativeMarksPerWrong` (optional) — `number \| undefined`
- `maxAttempts` (optional) — `number \| undefined`
- `shuffleQuestions` (optional) — `boolean \| undefined`
- `shuffleOptions` (optional) — `boolean \| undefined`
- `allowReview` (optional) — `boolean \| undefined`
- `immediateFeedback` (optional) — `boolean \| undefined`
- `isTimed` (optional) — `boolean \| undefined`
- `isPremium` (optional) — `boolean \| undefined`
- `practiceFilters` (optional) — `Record<string, unknown> \| undefined`
- `startsAt` (optional) — `string \| undefined`
- `endsAt` (optional) — `string \| undefined`

Example body

```json
{
  "examinationTypeId": "00000000-0000-4000-8000-000000000001",
  "title": "example",
  "durationMinutes": 1
}
```

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  description: null | string;
  instructions: null | string;
  mode: "PRACTICE" | "CBT" | "PAST_PAPER";
  durationMinutes: number;
  questionCount: null | number;
  passMark: null | string | number (decimal);
  negativeMarkingEnabled: boolean | boolean;
  negativeMarksPerWrong: null | string | number (decimal);
  scoringRules: null | string | number | false | true | JsonObject | JsonArray;
  maxAttempts: number;
  shuffleQuestions: boolean | boolean;
  shuffleOptions: boolean | boolean;
  allowReview: boolean | boolean;
  immediateFeedback: boolean | boolean;
  isTimed: boolean | boolean;
  practiceFilters: null | string | number | false | true | JsonObject | JsonArray;
  isPremium: boolean | boolean;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "CLOSED" | "ARCHIVED";
  startsAt: null | string (ISO 8601);
  endsAt: null | string (ISO 8601);
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  examinationTypeId: string;
  subjectId: null | string;
  createdById: string;
}
```

#### DELETE /api/v1/admin/cbt-exams/:id

archive.

Source: `src/modules/cbt/cbt-exams.controller.ts` · `archive`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### PATCH /api/v1/admin/cbt-exams/:id

update.

Source: `src/modules/cbt/cbt-exams.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `examinationTypeId` (optional) — `string \| undefined`
- `subjectId` (optional) — `string \| null \| undefined`
- `title` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `instructions` (optional) — `string \| undefined`
- `mode` (optional) — `AttemptMode \| undefined`
- `durationMinutes` (optional) — `number \| undefined`
- `questionCount` (optional) — `number \| null \| undefined`
- `passMark` (optional) — `number \| null \| undefined`
- `negativeMarkingEnabled` (optional) — `boolean \| undefined`
- `negativeMarksPerWrong` (optional) — `number \| null \| undefined`
- `maxAttempts` (optional) — `number \| undefined`
- `shuffleQuestions` (optional) — `boolean \| undefined`
- `shuffleOptions` (optional) — `boolean \| undefined`
- `allowReview` (optional) — `boolean \| undefined`
- `immediateFeedback` (optional) — `boolean \| undefined`
- `isTimed` (optional) — `boolean \| undefined`
- `isPremium` (optional) — `boolean \| undefined`
- `practiceFilters` (optional) — `Record<string, unknown> \| undefined`
- `startsAt` (optional) — `string \| null \| undefined`
- `endsAt` (optional) — `string \| null \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  description: null | string;
  instructions: null | string;
  mode: "PRACTICE" | "CBT" | "PAST_PAPER";
  durationMinutes: number;
  questionCount: null | number;
  passMark: null | string | number (decimal);
  negativeMarkingEnabled: boolean | boolean;
  negativeMarksPerWrong: null | string | number (decimal);
  scoringRules: null | string | number | false | true | JsonObject | JsonArray;
  maxAttempts: number;
  shuffleQuestions: boolean | boolean;
  shuffleOptions: boolean | boolean;
  allowReview: boolean | boolean;
  immediateFeedback: boolean | boolean;
  isTimed: boolean | boolean;
  practiceFilters: null | string | number | false | true | JsonObject | JsonArray;
  isPremium: boolean | boolean;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "CLOSED" | "ARCHIVED";
  startsAt: null | string (ISO 8601);
  endsAt: null | string (ISO 8601);
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  examinationTypeId: string;
  subjectId: null | string;
  createdById: string;
}
```

#### POST /api/v1/admin/cbt-exams/:id/publish

publish.

Source: `src/modules/cbt/cbt-exams.controller.ts` · `publish`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  description: null | string;
  instructions: null | string;
  mode: "PRACTICE" | "CBT" | "PAST_PAPER";
  durationMinutes: number;
  questionCount: null | number;
  passMark: null | string | number (decimal);
  negativeMarkingEnabled: boolean | boolean;
  negativeMarksPerWrong: null | string | number (decimal);
  scoringRules: null | string | number | false | true | JsonObject | JsonArray;
  maxAttempts: number;
  shuffleQuestions: boolean | boolean;
  shuffleOptions: boolean | boolean;
  allowReview: boolean | boolean;
  immediateFeedback: boolean | boolean;
  isTimed: boolean | boolean;
  practiceFilters: null | string | number | false | true | JsonObject | JsonArray;
  isPremium: boolean | boolean;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "CLOSED" | "ARCHIVED";
  startsAt: null | string (ISO 8601);
  endsAt: null | string (ISO 8601);
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  examinationTypeId: string;
  subjectId: null | string;
  createdById: string;
}
```

#### POST /api/v1/admin/cbt-exams/:id/questions

questions.

Source: `src/modules/cbt/cbt-exams.controller.ts` · `questions`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `questions` (required) — `ExamQuestionDto[]`

Example body

```json
{
  "questions": []
}
```

**Response type**

```ts
Array<{
    id: string;
    createdAt: string (ISO 8601);
    cbtExamId: string;
    questionId: string;
    order: number;
    points: string | number (decimal);
  }>
```

#### GET /api/v1/admin/lessons

list Admin.

Source: `src/modules/lessons/lessons.controller.ts` · `listAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `status` (optional) — `LessonStatus \| undefined`
- `page` (required) — `number`
- `limit` (required) — `number`
- `subjectId` (optional) — `string \| undefined`
- `examinationTypeId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`
- `teacherId` (optional) — `string \| undefined`
- `format` (optional) — `LessonFormat \| undefined`
- `minPrice` (optional) — `number \| undefined`
- `maxPrice` (optional) — `number \| undefined`
- `availabilityDay` (optional) — `DayOfWeek \| undefined`
- `availabilityStartMinute` (optional) — `number \| undefined`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<object>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### PATCH /api/v1/admin/lessons/:id/reviews/:reviewId

moderate Review.

Source: `src/modules/lessons/lessons.controller.ts` · `moderateReview`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Path parameters** — `reviewId`

`reviewId: string`

**Request body**

- `isPublished` (required) — `boolean`
- `notes` (optional) — `string \| undefined`

Example body

```json
{
  "isPublished": true
}
```

**Response type**

```ts
null | {
  id: string;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  lessonId: string;
  isPublished: boolean | boolean;
  bookingId: string;
  studentId: string;
  rating: number;
  comment: null | string;
  teacherReply: null | string;
  repliedAt: null | string (ISO 8601);
  moderatedById: null | string;
  moderatedAt: null | string (ISO 8601);
  moderationNotes: null | string;
}
```

#### PATCH /api/v1/admin/lessons/:id/status

set Admin Status.

Source: `src/modules/lessons/lessons.controller.ts` · `setAdminStatus`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `status` (required) — `LessonStatus`

Example body

```json
{
  "status": "DRAFT"
}
```

**Response type**

```ts
{
  id: string;
  status: "DRAFT" | "ARCHIVED" | "PUBLISHED";
}
```

#### GET /api/v1/admin/teachers

list Admin.

Source: `src/modules/teachers/teachers.controller.ts` · `listAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `subjectId` (optional) — `string \| undefined`
- `examinationTypeId` (optional) — `string \| undefined`
- `qualification` (optional) — `string \| undefined`
- `language` (optional) — `string \| undefined`
- `verificationStatus` (optional) — `TeacherVerificationStatus \| undefined`

**Response type**

```ts
{
  data: Array<object>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/admin/teachers/:id

get Admin.

Source: `src/modules/teachers/teachers.controller.ts` · `getAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### GET /api/v1/admin/teachers/:id/documents/:documentId/file

download Admin Document.

Source: `src/modules/teachers/teachers.controller.ts` · `downloadAdminDocument`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Path parameters** — `documentId`

`documentId: string`

**Response type**

```ts
void
```

#### PATCH /api/v1/admin/teachers/:id/review

Review, approve, reject or request more teacher information.

Source: `src/modules/teachers/teachers.controller.ts` · `review`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `action` (required) — `"UNDER_REVIEW" \| "REQUEST_INFORMATION" \| "APPROVE" \| "REJECT"`
- `notes` (optional) — `string \| undefined`

Example body

```json
{
  "action": "UNDER_REVIEW"
}
```

**Response type**

```ts
object
```

#### GET /api/v1/bookings

list Student Bookings.

Source: `src/modules/lessons/lessons.controller.ts` · `listStudentBookings`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `status` (optional) — `BookingStatus \| undefined`
- `period` (optional) — `"UPCOMING" \| "PREVIOUS" \| undefined`
- `page` (required) — `number`
- `limit` (required) — `number`

**Response type**

```ts
{
  data: Array<{
      id: string;
      status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      lessonId: string;
      studentId: string;
      scheduledStartAt: string (ISO 8601);
      scheduledEndAt: string (ISO 8601);
      rescheduledFromAt: null | string (ISO 8601);
      paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      idempotencyKey: null | string;
      paymentExpiresAt: null | string (ISO 8601);
      priceSnapshot: string | number (decimal);
      studentNotes: null | string;
      cancellationReason: null | string;
      meetingUrl: null | string;
      meetingPasscode: null | string;
      cancelledAt: null | string (ISO 8601);
      completedAt: null | string (ISO 8601);
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### POST /api/v1/bookings

Book an available lesson slot; paid bookings await verified payment.

Source: `src/modules/lessons/lessons.controller.ts` · `createBooking`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `lessonId` (required) — `string`
- `scheduledStartAt` (required) — `string`
- `studentNotes` (optional) — `string \| undefined`

Example body

```json
{
  "lessonId": "00000000-0000-4000-8000-000000000001",
  "scheduledStartAt": "2026-01-15T10:00:00.000Z"
}
```

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  lessonId: string;
  studentId: string;
  scheduledStartAt: string (ISO 8601);
  scheduledEndAt: string (ISO 8601);
  rescheduledFromAt: null | string (ISO 8601);
  paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  idempotencyKey: null | string;
  paymentExpiresAt: null | string (ISO 8601);
  priceSnapshot: string | number (decimal);
  studentNotes: null | string;
  cancellationReason: null | string;
  meetingUrl: null | string;
  meetingPasscode: null | string;
  cancelledAt: null | string (ISO 8601);
  completedAt: null | string (ISO 8601);
}
```

#### GET /api/v1/bookings/:id

get Student Booking.

Source: `src/modules/lessons/lessons.controller.ts` · `getStudentBooking`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  lessonId: string;
  studentId: string;
  scheduledStartAt: string (ISO 8601);
  scheduledEndAt: string (ISO 8601);
  rescheduledFromAt: null | string (ISO 8601);
  paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  idempotencyKey: null | string;
  paymentExpiresAt: null | string (ISO 8601);
  priceSnapshot: string | number (decimal);
  studentNotes: null | string;
  cancellationReason: null | string;
  meetingUrl: null | string;
  meetingPasscode: null | string;
  cancelledAt: null | string (ISO 8601);
  completedAt: null | string (ISO 8601);
}
```

#### POST /api/v1/bookings/:id/cancel

cancel Student Booking.

Source: `src/modules/lessons/lessons.controller.ts` · `cancelStudentBooking`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `reason` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  lessonId: string;
  studentId: string;
  scheduledStartAt: string (ISO 8601);
  scheduledEndAt: string (ISO 8601);
  rescheduledFromAt: null | string (ISO 8601);
  paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  idempotencyKey: null | string;
  paymentExpiresAt: null | string (ISO 8601);
  priceSnapshot: string | number (decimal);
  studentNotes: null | string;
  cancellationReason: null | string;
  meetingUrl: null | string;
  meetingPasscode: null | string;
  cancelledAt: null | string (ISO 8601);
  completedAt: null | string (ISO 8601);
}
```

#### POST /api/v1/bookings/:id/reschedule

reschedule Booking.

Source: `src/modules/lessons/lessons.controller.ts` · `rescheduleBooking`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `scheduledStartAt` (required) — `string`

Example body

```json
{
  "scheduledStartAt": "2026-01-15T10:00:00.000Z"
}
```

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  lessonId: string;
  studentId: string;
  scheduledStartAt: string (ISO 8601);
  scheduledEndAt: string (ISO 8601);
  rescheduledFromAt: null | string (ISO 8601);
  paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  idempotencyKey: null | string;
  paymentExpiresAt: null | string (ISO 8601);
  priceSnapshot: string | number (decimal);
  studentNotes: null | string;
  cancellationReason: null | string;
  meetingUrl: null | string;
  meetingPasscode: null | string;
  cancelledAt: null | string (ISO 8601);
  completedAt: null | string (ISO 8601);
}
```

#### GET /api/v1/cbt-exams

list.

Source: `src/modules/cbt/cbt-exams.controller.ts` · `list`

Success status: `200`.

**Response type**

```ts
Array<object>
```

#### GET /api/v1/cbt-exams/:id

get.

Source: `src/modules/cbt/cbt-exams.controller.ts` · `get`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### POST /api/v1/cbt-exams/:id/start

start.

Source: `src/modules/cbt/exam-attempts.controller.ts` · `start`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `questionCount` (optional) — `number \| undefined`
- `subjectId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`
- `subtopicId` (optional) — `string \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  id: string;
  cbtExamId: null | string;
  mode: "PRACTICE" | "CBT" | "PAST_PAPER";
  status: "IN_PROGRESS" | "SUBMITTED" | "GRADED" | "EXPIRED" | "ABANDONED";
  title: null | string;
  startedAt: string (ISO 8601);
  expiresAt: null | string (ISO 8601);
  submittedAt: null | string (ISO 8601);
  remainingSeconds: null | number;
  questions: Array<{
      explanation?: null | string;
      id: null | string;
      order: number;
      stem: string;
      imageUrl: null | string;
      questionType: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "NUMERIC";
      isFlagged: boolean | boolean;
      selectedOptionId: null | string;
      answered: boolean | boolean;
      options: Array<object>;
    }>;
  result: null | {
    id: string;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    submittedAt: null | string (ISO 8601);
    timeSpentSeconds: number;
    attemptId: string;
    totalQuestions: number;
    score: string | number (decimal);
    maxScore: string | number (decimal);
    percentage: string | number (decimal);
    grade: null | string;
    correctCount: number;
    wrongCount: number;
    unansweredCount: number;
    passed: null | boolean | boolean;
    statistics: null | string | number | false | true | JsonObject | JsonArray;
    configurationSnapshot: null | string | number | false | true | JsonObject | JsonArray;
    computedAt: string (ISO 8601);
  };
}
```

#### GET /api/v1/exam-attempts

list.

Source: `src/modules/cbt/exam-attempts.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<object>
```

#### GET /api/v1/exam-attempts/:id

get.

Source: `src/modules/cbt/exam-attempts.controller.ts` · `get`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  cbtExamId: null | string;
  mode: "PRACTICE" | "CBT" | "PAST_PAPER";
  status: "IN_PROGRESS" | "SUBMITTED" | "GRADED" | "EXPIRED" | "ABANDONED";
  title: null | string;
  startedAt: string (ISO 8601);
  expiresAt: null | string (ISO 8601);
  submittedAt: null | string (ISO 8601);
  remainingSeconds: null | number;
  questions: Array<{
      explanation?: null | string;
      id: null | string;
      order: number;
      stem: string;
      imageUrl: null | string;
      questionType: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "NUMERIC";
      isFlagged: boolean | boolean;
      selectedOptionId: null | string;
      answered: boolean | boolean;
      options: Array<object>;
    }>;
  result: null | {
    id: string;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    submittedAt: null | string (ISO 8601);
    timeSpentSeconds: number;
    attemptId: string;
    totalQuestions: number;
    score: string | number (decimal);
    maxScore: string | number (decimal);
    percentage: string | number (decimal);
    grade: null | string;
    correctCount: number;
    wrongCount: number;
    unansweredCount: number;
    passed: null | boolean | boolean;
    statistics: null | string | number | false | true | JsonObject | JsonArray;
    configurationSnapshot: null | string | number | false | true | JsonObject | JsonArray;
    computedAt: string (ISO 8601);
  };
}
```

#### PUT /api/v1/exam-attempts/:id/answers/:questionId

answer.

Source: `src/modules/cbt/exam-attempts.controller.ts` · `answer`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Path parameters** — `questionId`

`questionId: string`

**Request body**

- `optionId` (optional) — `string \| null \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  isCorrect?: boolean | boolean;
  explanation?: null | string;
  questionId: string;
  selectedOptionId: null | string;
  answered: boolean | boolean;
}
```

#### DELETE /api/v1/exam-attempts/:id/flag/:questionId

unflag.

Source: `src/modules/cbt/exam-attempts.controller.ts` · `unflag`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Path parameters** — `questionId`

`questionId: string`

**Response type**

```ts
{
  questionId: string;
  isFlagged: boolean | boolean;
}
```

#### POST /api/v1/exam-attempts/:id/flag/:questionId

flag.

Source: `src/modules/cbt/exam-attempts.controller.ts` · `flag`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Path parameters** — `questionId`

`questionId: string`

**Response type**

```ts
{
  questionId: string;
  isFlagged: boolean | boolean;
}
```

#### GET /api/v1/exam-attempts/:id/progress

progress.

Source: `src/modules/cbt/exam-attempts.controller.ts` · `progress`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  attemptId: string;
  status: "IN_PROGRESS" | "SUBMITTED" | "GRADED" | "EXPIRED" | "ABANDONED";
  total: number;
  answered: number;
  unanswered: number;
  flagged: number;
  remainingSeconds: null | number;
}
```

#### GET /api/v1/exam-attempts/:id/questions

questions.

Source: `src/modules/cbt/exam-attempts.controller.ts` · `questions`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  questions: Array<{
      explanation?: null | string;
      id: null | string;
      order: number;
      stem: string;
      imageUrl: null | string;
      questionType: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "NUMERIC";
      isFlagged: boolean | boolean;
      selectedOptionId: null | string;
      answered: boolean | boolean;
      options: Array<object>;
    }>;
}
```

#### POST /api/v1/exam-attempts/:id/submit

submit.

Source: `src/modules/cbt/exam-attempts.controller.ts` · `submit`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `idempotencyKey` (required) — `string`

Example body

```json
{
  "idempotencyKey": "example"
}
```

**Response type**

```ts
{
  id: string;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  submittedAt: null | string (ISO 8601);
  timeSpentSeconds: number;
  attemptId: string;
  totalQuestions: number;
  score: string | number (decimal);
  maxScore: string | number (decimal);
  percentage: string | number (decimal);
  grade: null | string;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  passed: null | boolean | boolean;
  statistics: null | string | number | false | true | JsonObject | JsonArray;
  configurationSnapshot: null | string | number | false | true | JsonObject | JsonArray;
  computedAt: string (ISO 8601);
}
```

#### GET /api/v1/lessons

Browse published lessons from verified teachers.

Source: `src/modules/lessons/lessons.controller.ts` · `listPublic`

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `subjectId` (optional) — `string \| undefined`
- `examinationTypeId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`
- `teacherId` (optional) — `string \| undefined`
- `format` (optional) — `LessonFormat \| undefined`
- `minPrice` (optional) — `number \| undefined`
- `maxPrice` (optional) — `number \| undefined`
- `availabilityDay` (optional) — `DayOfWeek \| undefined`
- `availabilityStartMinute` (optional) — `number \| undefined`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<object>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/lessons/:id

View a public lesson offering.

Source: `src/modules/lessons/lessons.controller.ts` · `getPublic`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### GET /api/v1/lessons/:id/reviews

List moderated public reviews for a lesson.

Source: `src/modules/lessons/lessons.controller.ts` · `listReviews`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `subjectId` (optional) — `string \| undefined`
- `examinationTypeId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`
- `teacherId` (optional) — `string \| undefined`
- `format` (optional) — `LessonFormat \| undefined`
- `minPrice` (optional) — `number \| undefined`
- `maxPrice` (optional) — `number \| undefined`
- `availabilityDay` (optional) — `DayOfWeek \| undefined`
- `availabilityStartMinute` (optional) — `number \| undefined`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<object>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### POST /api/v1/lessons/:id/reviews

Review a completed lesson booking.

Source: `src/modules/lessons/lessons.controller.ts` · `createReview`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `bookingId` (required) — `string`
- `rating` (required) — `number`
- `comment` (optional) — `string \| undefined`

Example body

```json
{
  "bookingId": "00000000-0000-4000-8000-000000000001",
  "rating": 1
}
```

**Response type**

```ts
{
  id: string;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  lessonId: string;
  isPublished: boolean | boolean;
  bookingId: string;
  studentId: string;
  rating: number;
  comment: null | string;
  teacherReply: null | string;
  repliedAt: null | string (ISO 8601);
  moderatedById: null | string;
  moderatedAt: null | string (ISO 8601);
  moderationNotes: null | string;
}
```

#### GET /api/v1/teachers

List publicly discoverable verified teachers.

Source: `src/modules/teachers/teachers.controller.ts` · `listPublic`

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `subjectId` (optional) — `string \| undefined`
- `examinationTypeId` (optional) — `string \| undefined`
- `qualification` (optional) — `string \| undefined`
- `language` (optional) — `string \| undefined`
- `verificationStatus` (optional) — `TeacherVerificationStatus \| undefined`

**Response type**

```ts
{
  data: Array<{
      id: string;
      fullName: string;
      headline: null | string;
      bio: null | string;
      yearsOfExperience: number;
      qualifications: Array<string>;
      qualificationSummary: null | string;
      teachingLanguages: Array<string>;
      publicEmail: null | string;
      publicPhone: null | string;
      hourlyRate: null | number;
      currency: string;
      verifiedAt: null | string (ISO 8601);
      profilePhotoUrl: null | string;
      subjects: Array<{ id: string; slug: string; name: string; }>;
      examinationTypes: Array<{ id: string; slug: string; name: string; }>;
      availability: Array<{ startMinute: number; dayOfWeek: DayOfWeek; endMinute: number; timezone: string; }>;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/teachers/:id

View a public verified teacher profile.

Source: `src/modules/teachers/teachers.controller.ts` · `getPublic`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  fullName: string;
  headline: null | string;
  bio: null | string;
  yearsOfExperience: number;
  qualifications: Array<string>;
  qualificationSummary: null | string;
  teachingLanguages: Array<string>;
  publicEmail: null | string;
  publicPhone: null | string;
  hourlyRate: null | number;
  currency: string;
  verifiedAt: null | string (ISO 8601);
  profilePhotoUrl: null | string;
  subjects: Array<{ id: string; slug: string; name: string; }>;
  examinationTypes: Array<{ id: string; slug: string; name: string; }>;
  availability: Array<{ startMinute: number; dayOfWeek: DayOfWeek; endMinute: number; timezone: string; }>;
}
```

#### GET /api/v1/teachers/me

get Mine.

Source: `src/modules/teachers/teachers.controller.ts` · `getMine`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
object
```

#### PATCH /api/v1/teachers/me

update Mine.

Source: `src/modules/teachers/teachers.controller.ts` · `updateMine`

Authentication: required by the route declarations.

Success status: `200`.

**Request body**

- `firstName` (optional) — `string \| undefined`
- `lastName` (optional) — `string \| undefined`
- `headline` (optional) — `string \| null \| undefined`
- `bio` (optional) — `string \| null \| undefined`
- `yearsOfExperience` (optional) — `number \| undefined`
- `qualifications` (optional) — `string[] \| undefined`
- `qualificationSummary` (optional) — `string \| null \| undefined`
- `teachingLanguages` (optional) — `string[] \| undefined`
- `subjectIds` (optional) — `string[] \| undefined`
- `examinationTypeIds` (optional) — `string[] \| undefined`
- `publicEmail` (optional) — `string \| null \| undefined`
- `publicPhone` (optional) — `string \| null \| undefined`
- `hourlyRate` (optional) — `number \| null \| undefined`
- `availability` (optional) — `TeacherAvailabilityInputDto[] \| undefined`

Example body

```json
{}
```

**Response type**

```ts
object
```

#### POST /api/v1/teachers/me

Create or initialize the authenticated teacher profile.

Source: `src/modules/teachers/teachers.controller.ts` · `createMine`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `firstName` (optional) — `string \| undefined`
- `lastName` (optional) — `string \| undefined`
- `headline` (optional) — `string \| null \| undefined`
- `bio` (optional) — `string \| null \| undefined`
- `yearsOfExperience` (optional) — `number \| undefined`
- `qualifications` (optional) — `string[] \| undefined`
- `qualificationSummary` (optional) — `string \| null \| undefined`
- `teachingLanguages` (optional) — `string[] \| undefined`
- `subjectIds` (optional) — `string[] \| undefined`
- `examinationTypeIds` (optional) — `string[] \| undefined`
- `publicEmail` (optional) — `string \| null \| undefined`
- `publicPhone` (optional) — `string \| null \| undefined`
- `hourlyRate` (optional) — `number \| null \| undefined`
- `availability` (optional) — `TeacherAvailabilityInputDto[] \| undefined`

Example body

```json
{}
```

**Response type**

```ts
object
```

#### GET /api/v1/teachers/me/bookings

list Teacher Bookings.

Source: `src/modules/lessons/lessons.controller.ts` · `listTeacherBookings`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `status` (optional) — `BookingStatus \| undefined`
- `period` (optional) — `"UPCOMING" \| "PREVIOUS" \| undefined`
- `page` (required) — `number`
- `limit` (required) — `number`

**Response type**

```ts
{
  data: Array<{
      id: string;
      status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      lessonId: string;
      studentId: string;
      scheduledStartAt: string (ISO 8601);
      scheduledEndAt: string (ISO 8601);
      rescheduledFromAt: null | string (ISO 8601);
      paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      idempotencyKey: null | string;
      paymentExpiresAt: null | string (ISO 8601);
      priceSnapshot: string | number (decimal);
      studentNotes: null | string;
      cancellationReason: null | string;
      meetingUrl: null | string;
      meetingPasscode: null | string;
      cancelledAt: null | string (ISO 8601);
      completedAt: null | string (ISO 8601);
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/teachers/me/bookings/:id

get Teacher Booking.

Source: `src/modules/lessons/lessons.controller.ts` · `getTeacherBooking`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  lessonId: string;
  studentId: string;
  scheduledStartAt: string (ISO 8601);
  scheduledEndAt: string (ISO 8601);
  rescheduledFromAt: null | string (ISO 8601);
  paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  idempotencyKey: null | string;
  paymentExpiresAt: null | string (ISO 8601);
  priceSnapshot: string | number (decimal);
  studentNotes: null | string;
  cancellationReason: null | string;
  meetingUrl: null | string;
  meetingPasscode: null | string;
  cancelledAt: null | string (ISO 8601);
  completedAt: null | string (ISO 8601);
}
```

#### PATCH /api/v1/teachers/me/bookings/:id/cancel

cancel Teacher Booking.

Source: `src/modules/lessons/lessons.controller.ts` · `cancelTeacherBooking`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `reason` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  lessonId: string;
  studentId: string;
  scheduledStartAt: string (ISO 8601);
  scheduledEndAt: string (ISO 8601);
  rescheduledFromAt: null | string (ISO 8601);
  paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  idempotencyKey: null | string;
  paymentExpiresAt: null | string (ISO 8601);
  priceSnapshot: string | number (decimal);
  studentNotes: null | string;
  cancellationReason: null | string;
  meetingUrl: null | string;
  meetingPasscode: null | string;
  cancelledAt: null | string (ISO 8601);
  completedAt: null | string (ISO 8601);
}
```

#### PATCH /api/v1/teachers/me/bookings/:id/complete

complete Booking.

Source: `src/modules/lessons/lessons.controller.ts` · `completeBooking`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  lessonId: string;
  studentId: string;
  scheduledStartAt: string (ISO 8601);
  scheduledEndAt: string (ISO 8601);
  rescheduledFromAt: null | string (ISO 8601);
  paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  idempotencyKey: null | string;
  paymentExpiresAt: null | string (ISO 8601);
  priceSnapshot: string | number (decimal);
  studentNotes: null | string;
  cancellationReason: null | string;
  meetingUrl: null | string;
  meetingPasscode: null | string;
  cancelledAt: null | string (ISO 8601);
  completedAt: null | string (ISO 8601);
}
```

#### PATCH /api/v1/teachers/me/bookings/:id/decision

decide Booking.

Source: `src/modules/lessons/lessons.controller.ts` · `decideBooking`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `action` (required) — `"REJECT" \| "ACCEPT"`
- `reason` (optional) — `string \| undefined`

Example body

```json
{
  "action": "REJECT"
}
```

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  lessonId: string;
  studentId: string;
  scheduledStartAt: string (ISO 8601);
  scheduledEndAt: string (ISO 8601);
  rescheduledFromAt: null | string (ISO 8601);
  paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  idempotencyKey: null | string;
  paymentExpiresAt: null | string (ISO 8601);
  priceSnapshot: string | number (decimal);
  studentNotes: null | string;
  cancellationReason: null | string;
  meetingUrl: null | string;
  meetingPasscode: null | string;
  cancelledAt: null | string (ISO 8601);
  completedAt: null | string (ISO 8601);
}
```

#### PATCH /api/v1/teachers/me/bookings/:id/meeting

set Meeting Details.

Source: `src/modules/lessons/lessons.controller.ts` · `setMeetingDetails`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `meetingUrl` (required) — `string`
- `meetingPasscode` (optional) — `string \| undefined`

Example body

```json
{
  "meetingUrl": "example"
}
```

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  lessonId: string;
  studentId: string;
  scheduledStartAt: string (ISO 8601);
  scheduledEndAt: string (ISO 8601);
  rescheduledFromAt: null | string (ISO 8601);
  paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  idempotencyKey: null | string;
  paymentExpiresAt: null | string (ISO 8601);
  priceSnapshot: string | number (decimal);
  studentNotes: null | string;
  cancellationReason: null | string;
  meetingUrl: null | string;
  meetingPasscode: null | string;
  cancelledAt: null | string (ISO 8601);
  completedAt: null | string (ISO 8601);
}
```

#### GET /api/v1/teachers/me/documents

list My Documents.

Source: `src/modules/teachers/teachers.controller.ts` · `listMyDocuments`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<object>
```

#### POST /api/v1/teachers/me/documents

upload Document.

Source: `src/modules/teachers/teachers.controller.ts` · `uploadDocument`

Authentication: required by the route declarations.

Success status: `201`.

Upload: multipart form data, field `file`.

**Request body**

- `documentType` (required) — `string`

Example body

```json
{
  "documentType": "example"
}
```

**Response type**

```ts
object
```

#### DELETE /api/v1/teachers/me/documents/:documentId

remove Document.

Source: `src/modules/teachers/teachers.controller.ts` · `removeDocument`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `documentId`

`documentId: string`

**Response type**

```ts
{
  id: string;
  removed: boolean | boolean;
}
```

#### GET /api/v1/teachers/me/documents/:documentId/file

download My Document.

Source: `src/modules/teachers/teachers.controller.ts` · `downloadMyDocument`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `documentId`

`documentId: string`

**Response type**

```ts
void
```

#### GET /api/v1/teachers/me/lessons

list Mine.

Source: `src/modules/lessons/lessons.controller.ts` · `listMine`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `subjectId` (optional) — `string \| undefined`
- `examinationTypeId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`
- `teacherId` (optional) — `string \| undefined`
- `format` (optional) — `LessonFormat \| undefined`
- `minPrice` (optional) — `number \| undefined`
- `maxPrice` (optional) — `number \| undefined`
- `availabilityDay` (optional) — `DayOfWeek \| undefined`
- `availabilityStartMinute` (optional) — `number \| undefined`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<object>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### POST /api/v1/teachers/me/lessons

create Mine.

Source: `src/modules/lessons/lessons.controller.ts` · `createMine`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `title` (required) — `string`
- `description` (required) — `string`
- `learningObjectives` (required) — `string[]`
- `subjectId` (required) — `string`
- `examinationTypeIds` (optional) — `string[] \| undefined`
- `topicIds` (optional) — `string[] \| undefined`
- `deliveryMode` (required) — `LessonDeliveryMode`
- `format` (required) — `LessonFormat`
- `price` (required) — `number`
- `currency` (required) — `string`
- `durationMinutes` (required) — `number`
- `maxStudents` (optional) — `number \| null \| undefined`
- `minimumNoticeMinutes` (optional) — `number \| undefined`
- `cancellationDeadlineHours` (optional) — `number \| undefined`
- `reschedulingDeadlineHours` (optional) — `number \| undefined`
- `requiresTeacherApproval` (optional) — `boolean \| undefined`
- `allowRescheduling` (optional) — `boolean \| undefined`

Example body

```json
{
  "title": "example",
  "description": "example",
  "learningObjectives": [],
  "subjectId": "00000000-0000-4000-8000-000000000001",
  "deliveryMode": "ONLINE",
  "format": "ONE_TO_ONE",
  "price": 1,
  "currency": "example",
  "durationMinutes": 1
}
```

**Response type**

```ts
object
```

#### DELETE /api/v1/teachers/me/lessons/:id

delete Mine.

Source: `src/modules/lessons/lessons.controller.ts` · `deleteMine`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  status: "ARCHIVED";
}
```

#### GET /api/v1/teachers/me/lessons/:id

get Mine.

Source: `src/modules/lessons/lessons.controller.ts` · `getMine`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### PATCH /api/v1/teachers/me/lessons/:id

update Mine.

Source: `src/modules/lessons/lessons.controller.ts` · `updateMine`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `title` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `learningObjectives` (optional) — `string[] \| undefined`
- `subjectId` (optional) — `string \| undefined`
- `examinationTypeIds` (optional) — `string[] \| undefined`
- `topicIds` (optional) — `string[] \| undefined`
- `deliveryMode` (optional) — `LessonDeliveryMode \| undefined`
- `format` (optional) — `LessonFormat \| undefined`
- `price` (optional) — `number \| undefined`
- `currency` (optional) — `string \| undefined`
- `durationMinutes` (optional) — `number \| undefined`
- `maxStudents` (optional) — `number \| null \| undefined`
- `minimumNoticeMinutes` (optional) — `number \| undefined`
- `cancellationDeadlineHours` (optional) — `number \| undefined`
- `reschedulingDeadlineHours` (optional) — `number \| undefined`
- `requiresTeacherApproval` (optional) — `boolean \| undefined`
- `allowRescheduling` (optional) — `boolean \| undefined`

Example body

```json
{}
```

**Response type**

```ts
object
```

#### POST /api/v1/teachers/me/lessons/:id/publish

publish.

Source: `src/modules/lessons/lessons.controller.ts` · `publish`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### POST /api/v1/teachers/me/lessons/:id/unpublish

unpublish.

Source: `src/modules/lessons/lessons.controller.ts` · `unpublish`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### POST /api/v1/teachers/me/profile-photo

upload Profile Photo.

Source: `src/modules/teachers/teachers.controller.ts` · `uploadProfilePhoto`

Authentication: required by the route declarations.

Success status: `201`.

Upload: multipart form data, field `file`.

**Response type**

```ts
{
  profilePhotoMediaId: string;
  publicAfterVerification: boolean | boolean;
}
```

#### POST /api/v1/teachers/me/verification

Submit or resubmit teacher verification information.

Source: `src/modules/teachers/teachers.controller.ts` · `submitVerification`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `legalName` (required) — `string`
- `identityDocumentType` (required) — `string`
- `identityCountry` (required) — `string`

Example body

```json
{
  "legalName": "example",
  "identityDocumentType": "example",
  "identityCountry": "example"
}
```

**Response type**

```ts
object
```

### admin/blog

#### GET /api/v1/admin/blog

List all articles including drafts (requires blog:read).

Source: `src/modules/blog/blog.controller.ts` · `listAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `status` (optional) — `PostStatus \| undefined`
- `authorId` (optional) — `string \| undefined`
- `page` (required) — `number`
- `limit` (required) — `number`
- `search` (optional) — `string \| undefined`
- `category` (optional) — `string \| undefined`
- `tag` (optional) — `string \| undefined`
- `sort` (optional) — `"RECENT" \| "POPULAR" \| undefined`

**Response type**

```ts
{
  data: Array<{
      id: string;
      title: string;
      slug: string;
      status: "DRAFT" | "SCHEDULED" | "ARCHIVED" | "PUBLISHED" | "IN_REVIEW";
      publishedAt: null | string (ISO 8601);
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      deletedAt: null | string (ISO 8601);
      coverMediaId: null | string;
      content: string;
      excerpt: null | string;
      categoryId: null | string;
      authorId: string;
      scheduledAt: null | string (ISO 8601);
      viewCount: number;
      metaTitle: null | string;
      metaDescription: null | string;
      metaKeywords: Array<string>;
      socialTitle: null | string;
      socialDescription: null | string;
      contentFormat: string;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### POST /api/v1/admin/blog

Create a draft article (requires blog:create).

Source: `src/modules/blog/blog.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `title` (required) — `string`
- `slug` (optional) — `string \| undefined`
- `excerpt` (optional) — `string \| null \| undefined`
- `content` (required) — `string`
- `categoryId` (optional) — `string \| null \| undefined`
- `tagIds` (optional) — `string[] \| undefined`
- `coverMediaId` (optional) — `string \| null \| undefined`
- `inlineMediaIds` (optional) — `string[] \| undefined`
- `metaTitle` (optional) — `string \| null \| undefined`
- `metaDescription` (optional) — `string \| null \| undefined`
- `metaKeywords` (optional) — `string[] \| undefined`
- `socialTitle` (optional) — `string \| null \| undefined`
- `socialDescription` (optional) — `string \| null \| undefined`

Example body

```json
{
  "title": "example",
  "content": "example"
}
```

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  status: "DRAFT" | "SCHEDULED" | "ARCHIVED" | "PUBLISHED" | "IN_REVIEW";
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  coverMediaId: null | string;
  content: string;
  excerpt: null | string;
  categoryId: null | string;
  authorId: string;
  scheduledAt: null | string (ISO 8601);
  viewCount: number;
  metaTitle: null | string;
  metaDescription: null | string;
  metaKeywords: Array<string>;
  socialTitle: null | string;
  socialDescription: null | string;
  contentFormat: string;
}
```

#### DELETE /api/v1/admin/blog/:id

Archive an article (requires blog:archive).

Source: `src/modules/blog/blog.controller.ts` · `archive`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### GET /api/v1/admin/blog/:id

Get any article by id (requires blog:read).

Source: `src/modules/blog/blog.controller.ts` · `getAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  status: "DRAFT" | "SCHEDULED" | "ARCHIVED" | "PUBLISHED" | "IN_REVIEW";
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  coverMediaId: null | string;
  content: string;
  excerpt: null | string;
  categoryId: null | string;
  authorId: string;
  scheduledAt: null | string (ISO 8601);
  viewCount: number;
  metaTitle: null | string;
  metaDescription: null | string;
  metaKeywords: Array<string>;
  socialTitle: null | string;
  socialDescription: null | string;
  contentFormat: string;
}
```

#### PATCH /api/v1/admin/blog/:id

Update an article (edit_own/edit_all enforced by service).

Source: `src/modules/blog/blog.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `title` (optional) — `string \| undefined`
- `slug` (optional) — `string \| undefined`
- `excerpt` (optional) — `string \| null \| undefined`
- `content` (optional) — `string \| undefined`
- `categoryId` (optional) — `string \| null \| undefined`
- `tagIds` (optional) — `string[] \| undefined`
- `coverMediaId` (optional) — `string \| null \| undefined`
- `inlineMediaIds` (optional) — `string[] \| undefined`
- `metaTitle` (optional) — `string \| null \| undefined`
- `metaDescription` (optional) — `string \| null \| undefined`
- `metaKeywords` (optional) — `string[] \| undefined`
- `socialTitle` (optional) — `string \| null \| undefined`
- `socialDescription` (optional) — `string \| null \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  status: "DRAFT" | "SCHEDULED" | "ARCHIVED" | "PUBLISHED" | "IN_REVIEW";
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  coverMediaId: null | string;
  content: string;
  excerpt: null | string;
  categoryId: null | string;
  authorId: string;
  scheduledAt: null | string (ISO 8601);
  viewCount: number;
  metaTitle: null | string;
  metaDescription: null | string;
  metaKeywords: Array<string>;
  socialTitle: null | string;
  socialDescription: null | string;
  contentFormat: string;
}
```

#### POST /api/v1/admin/blog/:id/publish

Publish an article (requires blog:publish).

Source: `src/modules/blog/blog.controller.ts` · `publish`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  status: "DRAFT" | "SCHEDULED" | "ARCHIVED" | "PUBLISHED" | "IN_REVIEW";
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  coverMediaId: null | string;
  content: string;
  excerpt: null | string;
  categoryId: null | string;
  authorId: string;
  scheduledAt: null | string (ISO 8601);
  viewCount: number;
  metaTitle: null | string;
  metaDescription: null | string;
  metaKeywords: Array<string>;
  socialTitle: null | string;
  socialDescription: null | string;
  contentFormat: string;
}
```

#### POST /api/v1/admin/blog/:id/restore

Restore an archived article to draft (requires blog:archive).

Source: `src/modules/blog/blog.controller.ts` · `restore`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  status: "DRAFT" | "SCHEDULED" | "ARCHIVED" | "PUBLISHED" | "IN_REVIEW";
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  coverMediaId: null | string;
  content: string;
  excerpt: null | string;
  categoryId: null | string;
  authorId: string;
  scheduledAt: null | string (ISO 8601);
  viewCount: number;
  metaTitle: null | string;
  metaDescription: null | string;
  metaKeywords: Array<string>;
  socialTitle: null | string;
  socialDescription: null | string;
  contentFormat: string;
}
```

#### POST /api/v1/admin/blog/:id/schedule

Schedule an article for future publication (requires blog:publish).

Source: `src/modules/blog/blog.controller.ts` · `schedule`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `scheduledAt` (required) — `string`

Example body

```json
{
  "scheduledAt": "2026-01-15T10:00:00.000Z"
}
```

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  status: "DRAFT" | "SCHEDULED" | "ARCHIVED" | "PUBLISHED" | "IN_REVIEW";
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  coverMediaId: null | string;
  content: string;
  excerpt: null | string;
  categoryId: null | string;
  authorId: string;
  scheduledAt: null | string (ISO 8601);
  viewCount: number;
  metaTitle: null | string;
  metaDescription: null | string;
  metaKeywords: Array<string>;
  socialTitle: null | string;
  socialDescription: null | string;
  contentFormat: string;
}
```

#### POST /api/v1/admin/blog/:id/unpublish

Unpublish an article back to draft (requires blog:publish).

Source: `src/modules/blog/blog.controller.ts` · `unpublish`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  title: string;
  slug: string;
  status: "DRAFT" | "SCHEDULED" | "ARCHIVED" | "PUBLISHED" | "IN_REVIEW";
  publishedAt: null | string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  coverMediaId: null | string;
  content: string;
  excerpt: null | string;
  categoryId: null | string;
  authorId: string;
  scheduledAt: null | string (ISO 8601);
  viewCount: number;
  metaTitle: null | string;
  metaDescription: null | string;
  metaKeywords: Array<string>;
  socialTitle: null | string;
  socialDescription: null | string;
  contentFormat: string;
}
```

#### GET /api/v1/admin/blog/analytics

Read blog analytics (requires blog:analytics_read).

Source: `src/modules/blog/blog.controller.ts` · `analytics`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `from` (optional) — `string \| undefined`
- `to` (optional) — `string \| undefined`
- `postId` (optional) — `string \| undefined`
- `limit` (required) — `number`

**Response type**

```ts
{
  posts: Array<object>;
  totalViews: number;
  totalPosts: number;
}
```

### admin/blog/categories

#### GET /api/v1/admin/blog/categories

List all categories including inactive ones (requires blog:categories_manage).

Source: `src/modules/blog/blog.controller.ts` · `listAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<object>
```

#### POST /api/v1/admin/blog/categories

Create a category (requires blog:categories_manage).

Source: `src/modules/blog/blog.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `name` (required) — `string`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| null \| undefined`
- `isActive` (optional) — `boolean \| undefined`

Example body

```json
{
  "name": "example"
}
```

**Response type**

```ts
object
```

#### DELETE /api/v1/admin/blog/categories/:id

Delete a category (requires blog:categories_manage).

Source: `src/modules/blog/blog.controller.ts` · `remove`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### PATCH /api/v1/admin/blog/categories/:id

Update a category (requires blog:categories_manage).

Source: `src/modules/blog/blog.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `name` (optional) — `string \| undefined`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| null \| undefined`
- `isActive` (optional) — `boolean \| undefined`

Example body

```json
{}
```

**Response type**

```ts
object
```

#### GET /api/v1/admin/blog/categories/public

List active categories.

Source: `src/modules/blog/blog.controller.ts` · `listPublic`

Success status: `200`.

**Response type**

```ts
Array<object>
```

### admin/blog/comments

#### GET /api/v1/admin/blog/comments

List comments for moderation (requires blog:comments_moderate).

Source: `src/modules/blog/blog.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `status` (optional) — `CommentStatus \| undefined`
- `hasOpenReports` (optional) — `boolean \| undefined`
- `page` (required) — `number`
- `limit` (required) — `number`

**Response type**

```ts
{
  data: Array<{
      id: string;
      status: "PENDING" | "REJECTED" | "APPROVED" | "SPAM";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      deletedAt: null | string (ISO 8601);
      moderatedById: null | string;
      moderatedAt: null | string (ISO 8601);
      content: string;
      authorId: string;
      postId: string;
      parentId: null | string;
      moderationNote: null | string;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### PATCH /api/v1/admin/blog/comments/:commentId/moderate

Approve/hide a comment (requires blog:comments_moderate).

Source: `src/modules/blog/blog.controller.ts` · `moderate`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `commentId`

`commentId: string`

**Request body**

- `status` (required) — `CommentStatus`
- `note` (optional) — `string \| undefined`

Example body

```json
{
  "status": "PENDING"
}
```

**Response type**

```ts
object
```

#### GET /api/v1/admin/blog/comments/reports

List open comment reports (requires blog:comments_moderate).

Source: `src/modules/blog/blog.controller.ts` · `listReports`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<object>
```

#### PATCH /api/v1/admin/blog/comments/reports/:reportId/review

Review a comment report (requires blog:comments_moderate).

Source: `src/modules/blog/blog.controller.ts` · `reviewReport`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `reportId`

`reportId: string`

**Request body**

- `status` (required) — `BlogCommentReportStatus`
- `note` (optional) — `string \| undefined`

Example body

```json
{
  "status": "OPEN"
}
```

**Response type**

```ts
object
```

### admin/blog/tags

#### GET /api/v1/admin/blog/tags

List all tags (requires blog:tags_manage).

Source: `src/modules/blog/blog.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<{ id: string; slug: string; name: string; _count: { posts: number; }; }>
```

#### POST /api/v1/admin/blog/tags

Create a tag (requires blog:tags_manage).

Source: `src/modules/blog/blog.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `name` (required) — `string`
- `slug` (optional) — `string \| undefined`

Example body

```json
{
  "name": "example"
}
```

**Response type**

```ts
{ id: string; slug: string; createdAt: Date; updatedAt: Date; name: string; }
```

#### DELETE /api/v1/admin/blog/tags/:id

Delete a tag (requires blog:tags_manage).

Source: `src/modules/blog/blog.controller.ts` · `remove`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### PATCH /api/v1/admin/blog/tags/:id

Update a tag (requires blog:tags_manage).

Source: `src/modules/blog/blog.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `name` (optional) — `string \| undefined`
- `slug` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{ id: string; slug: string; updatedAt: Date; name: string; }
```

### admin/extractions

#### GET /api/v1/admin/extractions

list.

Source: `src/modules/extraction/extraction-jobs.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<object>
```

#### GET /api/v1/admin/extractions/:id

get.

Source: `src/modules/extraction/extraction-jobs.controller.ts` · `get`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### GET /api/v1/admin/extractions/:id/questions

questions.

Source: `src/modules/extraction/extraction-jobs.controller.ts` · `questions`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Query parameters**

- `status` (optional) — `ExtractedQuestionStatus \| undefined`

**Response type**

```ts
Array<object>
```

#### POST /api/v1/admin/extractions/:id/retry

retry.

Source: `src/modules/extraction/extraction-jobs.controller.ts` · `retry`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{ id: string; status: ExtractionJobStatus; createdAt: Date; attemptNumber: number; }
```

#### GET /api/v1/admin/extractions/scans/:sourceId

scan.

Source: `src/modules/extraction/extraction-jobs.controller.ts` · `scan`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `sourceId`

`sourceId: string`

**Response type**

```ts
object
```

#### POST /api/v1/admin/extractions/scans/:sourceId/start

Queue page-by-page AI extraction for a licensed source.

Source: `src/modules/extraction/extraction-jobs.controller.ts` · `start`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `sourceId`

`sourceId: string`

**Response type**

```ts
{ id: string; status: ExtractionJobStatus; createdAt: Date; attemptNumber: number; }
```

### admin/extractions/questions

#### GET /api/v1/admin/extractions/questions/:id

get.

Source: `src/modules/extraction/extraction-review.controller.ts` · `get`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  status: "REJECTED" | "APPROVED" | "PENDING_REVIEW" | "NEEDS_CORRECTION" | "DUPLICATE";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  reviewNotes: null | string;
  reviewedAt: null | string (ISO 8601);
  reviewedById: null | string;
  stem: null | string;
  passageText: null | string;
  options: null | string | number | false | true | JsonObject | JsonArray;
  explanation: null | string;
  scanSourceId: string;
  extractionJobId: string;
  scannedPageId: null | string;
  sourceOrdinal: null | number;
  sourceQuestionNumber: null | string;
  rawPayload: null | string | number | false | true | JsonObject | JsonArray;
  proposedAnswer: null | string;
  confidence: null | string | number (decimal);
  processedAt: null | string (ISO 8601);
  processingError: null | string;
  suggestedExaminationTypeId: null | string;
  suggestedSubjectId: null | string;
  suggestedTopicId: null | string;
  suggestedSubtopicId: null | string;
  suggestedYear: null | number;
  suggestedDifficulty: null | "EASY" | "MEDIUM" | "HARD";
  suggestedQuestionType: null | "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "NUMERIC";
  approvedQuestionId: null | string;
}
```

#### PATCH /api/v1/admin/extractions/questions/:id

edit.

Source: `src/modules/extraction/extraction-review.controller.ts` · `edit`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `stem` (required) — `string`
- `options` (required) — `ExtractedOptionDto[]`
- `proposedAnswer` (optional) — `string \| null \| undefined`
- `explanation` (optional) — `string \| null \| undefined`
- `passageText` (optional) — `string \| null \| undefined`
- `examinationTypeId` (required) — `string`
- `subjectId` (required) — `string`
- `topicIds` (optional) — `string[] \| undefined`
- `subtopicId` (optional) — `string \| null \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`
- `questionType` (optional) — `QuestionType \| undefined`
- `year` (optional) — `number \| null \| undefined`

Example body

```json
{
  "stem": "example",
  "options": [],
  "examinationTypeId": "00000000-0000-4000-8000-000000000001",
  "subjectId": "00000000-0000-4000-8000-000000000001"
}
```

**Response type**

```ts
{ id: string; status: ExtractedQuestionStatus; updatedAt: Date; }
```

#### POST /api/v1/admin/extractions/questions/:id/approve

Human approve and publish one extraction to the question bank.

Source: `src/modules/extraction/extraction-review.controller.ts` · `approve`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `notes` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  extractedQuestionId: string;
  questionId: string;
  publicationStatus: string;
}
```

#### POST /api/v1/admin/extractions/questions/:id/reject

reject.

Source: `src/modules/extraction/extraction-review.controller.ts` · `reject`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `notes` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{ id: string; status: ExtractedQuestionStatus; reviewedAt: Date | null; }
```

#### POST /api/v1/admin/extractions/questions/:id/reprocess

reprocess.

Source: `src/modules/extraction/extraction-review.controller.ts` · `reprocess`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `notes` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{ id: string; status: ExtractionJobStatus; createdAt: Date; attemptNumber: number; }
```

#### POST /api/v1/admin/extractions/questions/bulk/approve

bulk Approve.

Source: `src/modules/extraction/extraction-review.controller.ts` · `bulkApprove`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `ids` (required) — `string[]`
- `notes` (optional) — `string \| undefined`

Example body

```json
{
  "ids": []
}
```

**Response type**

```ts
{
  approved: number;
  failed: number;
  results: Array<{
      id: string;
      result: { extractedQuestionId: string; questionId: string; publicationStatus: string; };
      error?: undefined;
    } | {
      id: string;
      error: string;
      result?: undefined;
    }>;
}
```

#### POST /api/v1/admin/extractions/questions/bulk/reject

bulk Reject.

Source: `src/modules/extraction/extraction-review.controller.ts` · `bulkReject`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `ids` (required) — `string[]`
- `notes` (optional) — `string \| undefined`

Example body

```json
{
  "ids": []
}
```

**Response type**

```ts
{
  rejected: number;
  failed: number;
  results: Array<{
      id: string;
      result: { id: string; status: ExtractedQuestionStatus; reviewedAt: Date | null; };
      error?: undefined;
    } | {
      id: string;
      error: string;
      result?: undefined;
    }>;
}
```

### admin/gamification

#### GET /api/v1/admin/gamification/config/leaderboard

Read leaderboard settings.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `getLeaderboardSettings`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  enabled: boolean | boolean;
  defaultLimit: number;
  maxLimit: number;
  minPointsToAppear: number;
  publicChallengeLeaderboards: boolean | boolean;
}
```

#### PATCH /api/v1/admin/gamification/config/leaderboard

Update leaderboard visibility, limits and threshold settings.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `updateLeaderboardSettings`

Authentication: required by the route declarations.

Success status: `200`.

**Request body**

- `enabled` (optional) — `boolean \| undefined`
- `defaultLimit` (optional) — `number \| undefined`
- `maxLimit` (optional) — `number \| undefined`
- `minPointsToAppear` (optional) — `number \| undefined`
- `publicChallengeLeaderboards` (optional) — `boolean \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  enabled: boolean | boolean;
  defaultLimit: number;
  maxLimit: number;
  minPointsToAppear: number;
  publicChallengeLeaderboards: boolean | boolean;
}
```

#### GET /api/v1/admin/gamification/config/rewards

Read point reward configuration.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `getRewards`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  practiceExamPoints: number;
  cbtExamPoints: number;
  challengeCompletionFallbackPoints: number;
  streakDailyPoints: number;
  badgeAwardPoints: number;
  streakMilestones: Array<{
      days: number;
      points: number;
    }>;
  performanceMilestones: Array<{
      key: string;
      metric: "PERCENTAGE";
      threshold: number;
      points: number;
    }>;
}
```

#### PATCH /api/v1/admin/gamification/config/rewards

Update point rewards for exams, challenges, streaks and badges.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `updateRewards`

Authentication: required by the route declarations.

Success status: `200`.

**Request body**

- `practiceExamPoints` (optional) — `number \| undefined`
- `cbtExamPoints` (optional) — `number \| undefined`
- `challengeCompletionFallbackPoints` (optional) — `number \| undefined`
- `streakDailyPoints` (optional) — `number \| undefined`
- `badgeAwardPoints` (optional) — `number \| undefined`
- `streakMilestones` (optional) — `StreakMilestoneDto[] \| undefined`
- `performanceMilestones` (optional) — `PerformanceMilestoneDto[] \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  practiceExamPoints: number;
  cbtExamPoints: number;
  challengeCompletionFallbackPoints: number;
  streakDailyPoints: number;
  badgeAwardPoints: number;
  streakMilestones: Array<{
      days: number;
      points: number;
    }>;
  performanceMilestones: Array<{
      key: string;
      metric: "PERCENTAGE";
      threshold: number;
      points: number;
    }>;
}
```

#### GET /api/v1/admin/gamification/config/rules

Read qualifying activity and adjustment rule configuration.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `getRules`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  qualifyingActivities: Array<"EXAM_COMPLETED" | "CHALLENGE_COMPLETED">;
  timezone: string;
  maxPointsPerAdjustment: number;
}
```

#### PATCH /api/v1/admin/gamification/config/rules

Update qualifying activities and adjustment limits.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `updateRules`

Authentication: required by the route declarations.

Success status: `200`.

**Request body**

- `qualifyingActivities` (optional) — `QualifyingActivity[] \| undefined`
- `timezone` (optional) — `string \| undefined`
- `maxPointsPerAdjustment` (optional) — `number \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  qualifyingActivities: Array<"EXAM_COMPLETED" | "CHALLENGE_COMPLETED">;
  timezone: string;
  maxPointsPerAdjustment: number;
}
```

#### POST /api/v1/admin/gamification/jobs/run

Run a gamification background job idempotently for operations/testing.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `runJob`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `job` (required) — `GamificationJobName`
- `userId` (optional) — `string \| undefined`
- `challengeId` (optional) — `string \| undefined`

Example body

```json
{
  "job": "challenge-lifecycle"
}
```

**Response type**

```ts
Record<string, unknown>
```

#### GET /api/v1/admin/gamification/leaderboards

List persisted leaderboard snapshots.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `listLeaderboards`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<object>
```

#### POST /api/v1/admin/gamification/leaderboards/recalculate

Recalculate all period and challenge leaderboard snapshots.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `recalculate`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `challengeId` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  periods: Array<{
      kind: "daily" | "weekly" | "monthly" | "all_time";
      entries: number;
    }>;
  challenges: number;
  challengeEntries: number;
}
```

#### POST /api/v1/admin/gamification/points/adjust

Make an audited idempotent manual points adjustment.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `adjustPoints`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `userId` (required) — `string`
- `delta` (required) — `number`
- `description` (optional) — `string \| undefined`
- `idempotencyKey` (optional) — `string \| undefined`

Example body

```json
{
  "userId": "00000000-0000-4000-8000-000000000001",
  "delta": 1
}
```

**Response type**

```ts
{
  transaction: {
    id: string;
    description: null | string;
    createdAt: string (ISO 8601);
    userId: string;
    reason: "OTHER" | "CHALLENGE_COMPLETION" | "BADGE_AWARDED" | "STUDY_STREAK" | "ADMIN_ADJUSTMENT";
    delta: number;
    referenceType: null | string;
    referenceId: null | string;
  };
  created: boolean | boolean;
  balance: number;
}
```

#### GET /api/v1/admin/gamification/points/transactions

List immutable point ledger entries with filters.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `listTransactions`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `userId` (optional) — `string \| undefined`
- `reason` (optional) — `PointReason \| undefined`

**Response type**

```ts
{
  data: Array<object>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/admin/gamification/reports

Read gamification reporting totals and point distribution by reason.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `reports`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  totals: {
    pointsInCirculation: number;
    positivePoints: number;
    negativePoints: number;
    ledgerEntries: number;
    participantsWithPoints: number;
    activeStudents: number;
    badgeAwards: number;
    leaderboards: number;
  };
  pointsByReason: Array<{
      reason: "OTHER" | "CHALLENGE_COMPLETION" | "BADGE_AWARDED" | "STUDY_STREAK" | "ADMIN_ADJUSTMENT";
      entries: number;
      net: number;
    }>;
  challengesByStatus: Array<{
      status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
      count: number;
    }>;
}
```

### admin/gamification/badges

#### GET /api/v1/admin/gamification/badges

List all badges with criteria and award counts.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `isActive` (optional) — `boolean \| undefined`

**Response type**

```ts
Array<{
    criteria: null | string | number | false | true | JsonObject | JsonArray | BadgeCriteriaConfig;
  }>
```

#### POST /api/v1/admin/gamification/badges

Create an achievement badge with server-evaluated criteria.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `name` (required) — `string`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| null \| undefined`
- `iconMediaId` (optional) — `string \| null \| undefined`
- `criteria` (required) — `BadgeCriteriaDto`
- `isActive` (optional) — `boolean \| undefined`

Example body

```json
{
  "name": "example",
  "criteria": {
    "type": "CHALLENGE_COMPLETION"
  }
}
```

**Response type**

```ts
{
  id: string;
  slug: string;
  description: null | string;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  name: string;
  isActive: boolean | boolean;
  iconMediaId: null | string;
  criteria: null | string | number | false | true | JsonObject | JsonArray;
}
```

#### DELETE /api/v1/admin/gamification/badges/:id

Deactivate a badge without deleting historical awards.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `deactivate`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{ id: string; slug: string; updatedAt: Date; name: string; isActive: boolean; }
```

#### PATCH /api/v1/admin/gamification/badges/:id

Update a badge, its criteria or active status.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `name` (optional) — `string \| undefined`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| null \| undefined`
- `iconMediaId` (optional) — `string \| null \| undefined`
- `criteria` (optional) — `BadgeCriteriaDto \| undefined`
- `isActive` (optional) — `boolean \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  id: string;
  slug: string;
  description: null | string;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  name: string;
  isActive: boolean | boolean;
  iconMediaId: null | string;
  criteria: null | string | number | false | true | JsonObject | JsonArray;
}
```

### admin/gamification/challenges

#### GET /api/v1/admin/gamification/challenges

List challenges including drafts and archived records.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `challengeStatus` (optional) — `ChallengeStatus \| undefined`
- `challengeType` (optional) — `ChallengeType \| undefined`
- `page` (required) — `number`
- `limit` (required) — `number`
- `status` (required) — `"all" \| "active" \| "upcoming" \| "completed"`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<{
      questionCount: number;
      cbtExamId: null | string;
      rules: ChallengeRulesConfig;
      id: string;
      title: string;
      slug: string;
      description: null | string;
      durationMinutes: null | number;
      status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
      startsAt: string (ISO 8601);
      endsAt: string (ISO 8601);
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      examinationTypeId: null | string;
      subjectId: null | string;
      createdById: string;
      challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
      rewardPoints: number;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### POST /api/v1/admin/gamification/challenges

Create a draft challenge with schedule and participation rules.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `title` (required) — `string`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| null \| undefined`
- `instructions` (optional) — `string \| null \| undefined`
- `challengeType` (optional) — `ChallengeType \| undefined`
- `examinationTypeId` (optional) — `string \| null \| undefined`
- `subjectId` (optional) — `string \| null \| undefined`
- `topicIds` (optional) — `string[] \| undefined`
- `subtopicIds` (optional) — `string[] \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`
- `difficulties` (optional) — `QuestionDifficulty[] \| undefined`
- `questionCount` (optional) — `number \| undefined`
- `questionIds` (optional) — `string[] \| undefined`
- `durationMinutes` (optional) — `number \| null \| undefined`
- `startsAt` (required) — `string`
- `endsAt` (required) — `string`
- `rewardPoints` (optional) — `number \| undefined`
- `participationRules` (optional) — `ChallengeParticipationRulesDto \| undefined`
- `rewardBadgeSlug` (optional) — `string \| undefined`
- `shuffleQuestions` (optional) — `boolean \| undefined`
- `shuffleOptions` (optional) — `boolean \| undefined`
- `allowReview` (optional) — `boolean \| undefined`

Example body

```json
{
  "title": "example",
  "startsAt": "2026-01-15T10:00:00.000Z",
  "endsAt": "2026-01-15T10:00:00.000Z"
}
```

**Response type**

```ts
{
  questionCount: number;
  cbtExamId: null | string;
  rules: {
    instructions?: string;
    topicIds: Array<string>;
    subtopicIds: Array<string>;
    difficulties: Array<"EASY" | "MEDIUM" | "HARD">;
    questionCount: number;
    questionIds: Array<string>;
    shuffleQuestions: boolean | boolean;
    shuffleOptions: boolean | boolean;
    allowReview: boolean | boolean;
    participationRules: {
      minPoints?: number;
      maxParticipants?: number;
      allowLateJoin?: boolean | boolean;
      eligibleExaminationTypeIds?: Array<string>;
    };
    rewards: {
      badgeSlug?: string;
    };
    cbtExamId?: string;
  };
  id: string;
  title: string;
  slug: string;
  description: null | string;
  durationMinutes: null | number;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  startsAt: string (ISO 8601);
  endsAt: string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  examinationTypeId: null | string;
  subjectId: null | string;
  createdById: string;
  challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
  rewardPoints: number;
}
```

#### GET /api/v1/admin/gamification/challenges/:id

Get full challenge configuration, questions and leaderboard preview.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `get`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  cbtExam: null | object;
  leaderboard: {
    entries: Array<object>;
    meta: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNextPage: boolean | boolean;
      hasPreviousPage: boolean | boolean;
    };
    challenge: {
      id: string;
      title: string;
      slug: string;
      status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
      startsAt: string (ISO 8601);
      endsAt: string (ISO 8601);
    };
  };
  questionCount: number;
  cbtExamId: null | string;
  rules: {
    instructions?: string;
    topicIds: Array<string>;
    subtopicIds: Array<string>;
    difficulties: Array<"EASY" | "MEDIUM" | "HARD">;
    questionCount: number;
    questionIds: Array<string>;
    shuffleQuestions: boolean | boolean;
    shuffleOptions: boolean | boolean;
    allowReview: boolean | boolean;
    participationRules: {
      minPoints?: number;
      maxParticipants?: number;
      allowLateJoin?: boolean | boolean;
      eligibleExaminationTypeIds?: Array<string>;
    };
    rewards: {
      badgeSlug?: string;
    };
    cbtExamId?: string;
  };
  id: string;
  title: string;
  slug: string;
  description: null | string;
  durationMinutes: null | number;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  startsAt: string (ISO 8601);
  endsAt: string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  examinationTypeId: null | string;
  subjectId: null | string;
  createdById: string;
  challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
  rewardPoints: number;
}
```

#### PATCH /api/v1/admin/gamification/challenges/:id

Edit a draft or scheduled challenge.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `title` (optional) — `string \| undefined`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| null \| undefined`
- `instructions` (optional) — `string \| null \| undefined`
- `challengeType` (optional) — `ChallengeType \| undefined`
- `examinationTypeId` (optional) — `string \| null \| undefined`
- `subjectId` (optional) — `string \| null \| undefined`
- `topicIds` (optional) — `string[] \| undefined`
- `subtopicIds` (optional) — `string[] \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`
- `difficulties` (optional) — `QuestionDifficulty[] \| undefined`
- `questionCount` (optional) — `number \| undefined`
- `questionIds` (optional) — `string[] \| undefined`
- `durationMinutes` (optional) — `number \| null \| undefined`
- `startsAt` (optional) — `string \| undefined`
- `endsAt` (optional) — `string \| undefined`
- `rewardPoints` (optional) — `number \| undefined`
- `participationRules` (optional) — `ChallengeParticipationRulesDto \| undefined`
- `rewardBadgeSlug` (optional) — `string \| undefined`
- `shuffleQuestions` (optional) — `boolean \| undefined`
- `shuffleOptions` (optional) — `boolean \| undefined`
- `allowReview` (optional) — `boolean \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  questionCount: number;
  cbtExamId: null | string;
  rules: {
    instructions?: string;
    topicIds: Array<string>;
    subtopicIds: Array<string>;
    difficulties: Array<"EASY" | "MEDIUM" | "HARD">;
    questionCount: number;
    questionIds: Array<string>;
    shuffleQuestions: boolean | boolean;
    shuffleOptions: boolean | boolean;
    allowReview: boolean | boolean;
    participationRules: {
      minPoints?: number;
      maxParticipants?: number;
      allowLateJoin?: boolean | boolean;
      eligibleExaminationTypeIds?: Array<string>;
    };
    rewards: {
      badgeSlug?: string;
    };
    cbtExamId?: string;
  };
  id: string;
  title: string;
  slug: string;
  description: null | string;
  durationMinutes: null | number;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  startsAt: string (ISO 8601);
  endsAt: string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  examinationTypeId: null | string;
  subjectId: null | string;
  createdById: string;
  challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
  rewardPoints: number;
}
```

#### POST /api/v1/admin/gamification/challenges/:id/archive

Archive/cancel a challenge and close its linked examination.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `archive`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  questionCount: number;
  cbtExamId: null | string;
  rules: {
    instructions?: string;
    topicIds: Array<string>;
    subtopicIds: Array<string>;
    difficulties: Array<"EASY" | "MEDIUM" | "HARD">;
    questionCount: number;
    questionIds: Array<string>;
    shuffleQuestions: boolean | boolean;
    shuffleOptions: boolean | boolean;
    allowReview: boolean | boolean;
    participationRules: {
      minPoints?: number;
      maxParticipants?: number;
      allowLateJoin?: boolean | boolean;
      eligibleExaminationTypeIds?: Array<string>;
    };
    rewards: {
      badgeSlug?: string;
    };
    cbtExamId?: string;
  };
  id: string;
  title: string;
  slug: string;
  description: null | string;
  durationMinutes: null | number;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  startsAt: string (ISO 8601);
  endsAt: string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  examinationTypeId: null | string;
  subjectId: null | string;
  createdById: string;
  challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
  rewardPoints: number;
}
```

#### GET /api/v1/admin/gamification/challenges/:id/leaderboard

View the challenge leaderboard including unpublished challenges.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `leaderboard`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`

**Response type**

```ts
{
  scope: string;
  challenge: {
    id: string;
    title: string;
    slug: string;
    status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
    startsAt: string (ISO 8601);
    endsAt: string (ISO 8601);
  };
  entries: Array<{
      rank: number;
      displayName: string;
      avatarUrl: null | string;
      score: number;
      correctCount: number;
      timeSpentSeconds: number;
      completedAt: null | string (ISO 8601);
      isCurrentUser: boolean | boolean;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
  currentUser: null | {
    rank: null | number;
    score: number;
    correctCount: number;
    timeSpentSeconds: number;
    hidden: boolean | boolean;
    optedOut: boolean | boolean;
  };
}
```

#### GET /api/v1/admin/gamification/challenges/:id/participants

List challenge participants and scores for reporting.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `participants`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`

**Response type**

```ts
{
  challenge: { id: string; title: string; };
  data: Array<{
      score: null | number;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### POST /api/v1/admin/gamification/challenges/:id/publish

Publish a challenge and prepare its linked CBT examination and question snapshot.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `publish`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  questionCount: number;
  cbtExamId: null | string;
  rules: {
    instructions?: string;
    topicIds: Array<string>;
    subtopicIds: Array<string>;
    difficulties: Array<"EASY" | "MEDIUM" | "HARD">;
    questionCount: number;
    questionIds: Array<string>;
    shuffleQuestions: boolean | boolean;
    shuffleOptions: boolean | boolean;
    allowReview: boolean | boolean;
    participationRules: {
      minPoints?: number;
      maxParticipants?: number;
      allowLateJoin?: boolean | boolean;
      eligibleExaminationTypeIds?: Array<string>;
    };
    rewards: {
      badgeSlug?: string;
    };
    cbtExamId?: string;
  };
  id: string;
  title: string;
  slug: string;
  description: null | string;
  durationMinutes: null | number;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  startsAt: string (ISO 8601);
  endsAt: string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  examinationTypeId: null | string;
  subjectId: null | string;
  createdById: string;
  challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
  rewardPoints: number;
}
```

#### POST /api/v1/admin/gamification/challenges/:id/questions

Set the published questions used by a draft or scheduled challenge.

Source: `src/modules/gamification/admin-gamification.controller.ts` · `setQuestions`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `questionIds` (required) — `string[]`

Example body

```json
{
  "questionIds": []
}
```

**Response type**

```ts
{
  questionCount: number;
  cbtExamId: null | string;
  rules: {
    instructions?: string;
    topicIds: Array<string>;
    subtopicIds: Array<string>;
    difficulties: Array<"EASY" | "MEDIUM" | "HARD">;
    questionCount: number;
    questionIds: Array<string>;
    shuffleQuestions: boolean | boolean;
    shuffleOptions: boolean | boolean;
    allowReview: boolean | boolean;
    participationRules: {
      minPoints?: number;
      maxParticipants?: number;
      allowLateJoin?: boolean | boolean;
      eligibleExaminationTypeIds?: Array<string>;
    };
    rewards: {
      badgeSlug?: string;
    };
    cbtExamId?: string;
  };
  id: string;
  title: string;
  slug: string;
  description: null | string;
  durationMinutes: null | number;
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  startsAt: string (ISO 8601);
  endsAt: string (ISO 8601);
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  examinationTypeId: null | string;
  subjectId: null | string;
  createdById: string;
  challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
  rewardPoints: number;
}
```

### admin/payments

#### GET /api/v1/admin/payments

Search and filter all payments (including failed transactions) by status, provider, purpose, user, currency or date.

Source: `src/modules/payments/payments.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (optional) — `number \| undefined`
- `limit` (optional) — `number \| undefined`
- `status` (optional) — `PaymentStatus \| undefined`
- `verificationStatus` (optional) — `PaymentVerificationStatus \| undefined`
- `provider` (optional) — `PaymentProvider \| undefined`
- `purpose` (optional) — `PaymentPurpose \| undefined`
- `currency` (optional) — `string \| undefined`
- `userId` (optional) — `string \| undefined`
- `search` (optional) — `string \| undefined`
- `from` (optional) — `string \| undefined`
- `to` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<{
      id: string;
      reference: string;
      userId: string;
      planId: null | string;
      subscriptionId: null | string;
      lessonBookingId: null | string;
      provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
      providerReference: null | string;
      purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
      amount: number;
      amountMinor: number;
      currency: string;
      status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
      verifiedAt: null | string (ISO 8601);
      verifiedAmount: null | number;
      verifiedCurrency: null | string;
      initiatedAt: string (ISO 8601);
      paidAt: null | string (ISO 8601);
      failedAt: null | string (ISO 8601);
      failureReason: null | string;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      plan: null | object;
      subscription: null | object;
      lessonBooking: null | object;
      refunds: Array<object | object>;
      receiptAvailable: boolean | boolean;
    } | {
      user: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
      webhookEvents: Array<object>;
      teacherEarning: null | object;
      id: string;
      reference: string;
      userId: string;
      planId: null | string;
      subscriptionId: null | string;
      lessonBookingId: null | string;
      provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
      providerReference: null | string;
      purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
      amount: number;
      amountMinor: number;
      currency: string;
      status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
      verifiedAt: null | string (ISO 8601);
      verifiedAmount: null | number;
      verifiedCurrency: null | string;
      initiatedAt: string (ISO 8601);
      paidAt: null | string (ISO 8601);
      failedAt: null | string (ISO 8601);
      failureReason: null | string;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      plan: null | object;
      subscription: null | object;
      lessonBooking: null | object;
      refunds: Array<object | object>;
      receiptAvailable: boolean | boolean;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/admin/payments/:idOrReference

Get full payment details including user, subscription/booking, refunds, webhook events and teacher earning.

Source: `src/modules/payments/payments.controller.ts` · `get`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `idOrReference`

`idOrReference: string`

**Response type**

```ts
{
  id: string;
  reference: string;
  userId: string;
  planId: null | string;
  subscriptionId: null | string;
  lessonBookingId: null | string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  providerReference: null | string;
  purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
  amount: number;
  amountMinor: number;
  currency: string;
  status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
  verifiedAt: null | string (ISO 8601);
  verifiedAmount: null | number;
  verifiedCurrency: null | string;
  initiatedAt: string (ISO 8601);
  paidAt: null | string (ISO 8601);
  failedAt: null | string (ISO 8601);
  failureReason: null | string;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  plan: null | {
    id: string;
    slug: string;
    description: null | string;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    deletedAt: null | string (ISO 8601);
    name: string;
    price: string | number (decimal);
    currency: string;
    isActive: boolean | boolean;
    sortOrder: number;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
    intervalCount: number;
    trialDays: number;
    isPublic: boolean | boolean;
  };
  subscription: null | object;
  lessonBooking: null | {
    id: string;
    status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    currency: string;
    lessonId: string;
    studentId: string;
    scheduledStartAt: string (ISO 8601);
    scheduledEndAt: string (ISO 8601);
    rescheduledFromAt: null | string (ISO 8601);
    paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    idempotencyKey: null | string;
    paymentExpiresAt: null | string (ISO 8601);
    priceSnapshot: string | number (decimal);
    studentNotes: null | string;
    cancellationReason: null | string;
    meetingUrl: null | string;
    meetingPasscode: null | string;
    cancelledAt: null | string (ISO 8601);
    completedAt: null | string (ISO 8601);
  };
  refunds: Array<{
      amount: number;
      amountMinor: number;
    } | {
      amount: number;
      amountMinor: number;
      id: string;
      status: "PENDING" | "CANCELLED" | "PROCESSING" | "SUCCESSFUL" | "FAILED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      verifiedAt: null | string (ISO 8601);
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      idempotencyKey: null | string;
      provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
      failureReason: null | string;
      reason: null | string;
      requestedById: null | string;
      processedAt: null | string (ISO 8601);
      paymentId: string;
      providerRefundReference: null | string;
      requestedAt: string (ISO 8601);
    }>;
  receiptAvailable: boolean | boolean;
} | {
  user: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
  webhookEvents: Array<object>;
  teacherEarning: null | {
    grossAmount: number;
    platformCommissionAmount: number;
    netAmount: number;
    commissionRate: number;
    id: string;
    status: "PENDING" | "CANCELLED" | "AVAILABLE" | "PAID" | "HELD";
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    teacherProfileId: string;
    currency: string;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    lessonBookingId: null | string;
    paidAt: null | string (ISO 8601);
    paymentId: string;
    payoutReference: null | string;
    availableAt: null | string (ISO 8601);
  };
  id: string;
  reference: string;
  userId: string;
  planId: null | string;
  subscriptionId: null | string;
  lessonBookingId: null | string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  providerReference: null | string;
  purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
  amount: number;
  amountMinor: number;
  currency: string;
  status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
  verifiedAt: null | string (ISO 8601);
  verifiedAmount: null | number;
  verifiedCurrency: null | string;
  initiatedAt: string (ISO 8601);
  paidAt: null | string (ISO 8601);
  failedAt: null | string (ISO 8601);
  failureReason: null | string;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  plan: null | {
    id: string;
    slug: string;
    description: null | string;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    deletedAt: null | string (ISO 8601);
    name: string;
    price: string | number (decimal);
    currency: string;
    isActive: boolean | boolean;
    sortOrder: number;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
    intervalCount: number;
    trialDays: number;
    isPublic: boolean | boolean;
  };
  subscription: null | object;
  lessonBooking: null | {
    id: string;
    status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    currency: string;
    lessonId: string;
    studentId: string;
    scheduledStartAt: string (ISO 8601);
    scheduledEndAt: string (ISO 8601);
    rescheduledFromAt: null | string (ISO 8601);
    paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    idempotencyKey: null | string;
    paymentExpiresAt: null | string (ISO 8601);
    priceSnapshot: string | number (decimal);
    studentNotes: null | string;
    cancellationReason: null | string;
    meetingUrl: null | string;
    meetingPasscode: null | string;
    cancelledAt: null | string (ISO 8601);
    completedAt: null | string (ISO 8601);
  };
  refunds: Array<{
      amount: number;
      amountMinor: number;
    } | {
      amount: number;
      amountMinor: number;
      id: string;
      status: "PENDING" | "CANCELLED" | "PROCESSING" | "SUCCESSFUL" | "FAILED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      verifiedAt: null | string (ISO 8601);
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      idempotencyKey: null | string;
      provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
      failureReason: null | string;
      reason: null | string;
      requestedById: null | string;
      processedAt: null | string (ISO 8601);
      paymentId: string;
      providerRefundReference: null | string;
      requestedAt: string (ISO 8601);
    }>;
  receiptAvailable: boolean | boolean;
}
```

#### POST /api/v1/admin/payments/:idOrReference/refund

Initiate a full or partial refund for an eligible successful payment; verified provider refunds update payment, booking and teacher earnings.

Source: `src/modules/payments/payments.controller.ts` · `refund`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `idOrReference`

`idOrReference: string`

**Request body**

- `amount` (optional) — `number \| undefined`
- `reason` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
unknown
```

#### POST /api/v1/admin/payments/:idOrReference/verify

Independently verify a payment with the provider and reconcile its status/entitlements.

Source: `src/modules/payments/payments.controller.ts` · `verify`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `idOrReference`

`idOrReference: string`

**Response type**

```ts
{ verified: boolean; ignored: boolean; providerStatus: PaymentStatus; payment: { id: string; reference: string; userId: string; planId: string | null; subscriptionId: string | null
```

#### GET /api/v1/admin/payments/refunds

List payment refunds with search and filters.

Source: `src/modules/payments/payments.controller.ts` · `listRefunds`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (optional) — `number \| undefined`
- `limit` (optional) — `number \| undefined`
- `status` (optional) — `PaymentRefundStatus \| undefined`
- `provider` (optional) — `PaymentProvider \| undefined`
- `paymentId` (optional) — `string \| undefined`
- `search` (optional) — `string \| undefined`
- `from` (optional) — `string \| undefined`
- `to` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<unknown>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/admin/payments/refunds/:refundId

Get refund details and provider reference.

Source: `src/modules/payments/payments.controller.ts` · `getRefund`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `refundId`

`refundId: string`

**Response type**

```ts
unknown
```

#### POST /api/v1/admin/payments/refunds/:refundId/verify

Verify a pending refund with the payment provider and finalize payment/booking state.

Source: `src/modules/payments/payments.controller.ts` · `verifyRefund`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `refundId`

`refundId: string`

**Response type**

```ts
unknown
```

#### GET /api/v1/admin/payments/stats

Get payment, refund and teacher commission/earning reports grouped by status and currency.

Source: `src/modules/payments/payments.controller.ts` · `stats`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  payments: {
    total: number;
    byStatus: Record<string, { count: number; amount: number; }>;
    failedCount: number;
    successfulVolume: Array<{ purpose: PaymentPurpose; currency: string; count: number; amount: number; }>;
  };
  refunds: {
    total: number;
    byStatus: Array<{ status: PaymentRefundStatus; count: number; amount: number; }>;
    successfulVolume: Array<{ currency: string; count: number; amount: number; }>;
  };
  teacherEarnings: Array<{
      status: "PENDING" | "CANCELLED" | "AVAILABLE" | "PAID" | "HELD";
      currency: string;
      count: number;
      grossAmount: number;
      platformCommissionAmount: number;
      netAmount: number;
    }>;
}
```

### admin/plans

#### GET /api/v1/admin/plans

List all plans including inactive and private plans.

Source: `src/modules/payments/plans.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (optional) — `number \| undefined`
- `limit` (optional) — `number \| undefined`
- `search` (optional) — `string \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `isPublic` (optional) — `boolean \| undefined`
- `currency` (optional) — `string \| undefined`
- `billingInterval` (optional) — `BillingInterval \| undefined`

**Response type**

```ts
{
  data: Array<{
      benefits: Array<object>;
      features: Array<object>;
      metadata?: null | string | number | false | true | JsonObject | JsonArray;
      subscriptionCount?: number;
      createdAt?: string (ISO 8601);
      updatedAt?: string (ISO 8601);
      deletedAt?: null | string (ISO 8601);
      id: string;
      name: string;
      slug: string;
      description: null | string;
      price: number;
      priceMinor: number;
      currency: string;
      billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
      intervalCount: number;
      trialDays: number;
      isActive: boolean | boolean;
      isPublic: boolean | boolean;
      isFree: boolean | boolean;
      sortOrder: number;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### POST /api/v1/admin/plans

Create a subscription plan with configurable price and features.

Source: `src/modules/payments/plans.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `name` (required) — `string`
- `slug` (required) — `string`
- `description` (optional) — `string \| undefined`
- `price` (required) — `number`
- `currency` (required) — `string`
- `billingInterval` (required) — `BillingInterval`
- `intervalCount` (optional) — `number \| undefined`
- `trialDays` (optional) — `number \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `isPublic` (optional) — `boolean \| undefined`
- `sortOrder` (optional) — `number \| undefined`
- `metadata` (optional) — `Record<string, unknown> \| undefined`
- `features` (optional) — `PlanFeatureDto[] \| undefined`

Example body

```json
{
  "name": "example",
  "slug": "example",
  "price": 1,
  "currency": "example",
  "billingInterval": "MONTHLY"
}
```

**Response type**

```ts
{
  benefits: Array<{
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  features: Array<{
      id: string;
      planId: string;
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  metadata?: null | string | number | false | true | JsonObject | JsonArray;
  subscriptionCount?: number;
  createdAt?: string (ISO 8601);
  updatedAt?: string (ISO 8601);
  deletedAt?: null | string (ISO 8601);
  id: string;
  name: string;
  slug: string;
  description: null | string;
  price: number;
  priceMinor: number;
  currency: string;
  billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
  intervalCount: number;
  trialDays: number;
  isActive: boolean | boolean;
  isPublic: boolean | boolean;
  isFree: boolean | boolean;
  sortOrder: number;
}
```

#### DELETE /api/v1/admin/plans/:id

Soft-delete a plan without affecting existing subscriptions.

Source: `src/modules/payments/plans.controller.ts` · `remove`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  deleted: boolean | boolean;
}
```

#### GET /api/v1/admin/plans/:id

Get plan details for administration.

Source: `src/modules/payments/plans.controller.ts` · `get`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  benefits: Array<{
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  features: Array<{
      id: string;
      planId: string;
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  metadata?: null | string | number | false | true | JsonObject | JsonArray;
  subscriptionCount?: number;
  createdAt?: string (ISO 8601);
  updatedAt?: string (ISO 8601);
  deletedAt?: null | string (ISO 8601);
  id: string;
  name: string;
  slug: string;
  description: null | string;
  price: number;
  priceMinor: number;
  currency: string;
  billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
  intervalCount: number;
  trialDays: number;
  isActive: boolean | boolean;
  isPublic: boolean | boolean;
  isFree: boolean | boolean;
  sortOrder: number;
}
```

#### PATCH /api/v1/admin/plans/:id

Update plan price, currency, description, benefits or metadata.

Source: `src/modules/payments/plans.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `name` (optional) — `string \| undefined`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `price` (optional) — `number \| undefined`
- `currency` (optional) — `string \| undefined`
- `billingInterval` (optional) — `BillingInterval \| undefined`
- `intervalCount` (optional) — `number \| undefined`
- `trialDays` (optional) — `number \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `isPublic` (optional) — `boolean \| undefined`
- `sortOrder` (optional) — `number \| undefined`
- `metadata` (optional) — `Record<string, unknown> \| undefined`
- `features` (optional) — `PlanFeatureDto[] \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  benefits: Array<{
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  features: Array<{
      id: string;
      planId: string;
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  metadata?: null | string | number | false | true | JsonObject | JsonArray;
  subscriptionCount?: number;
  createdAt?: string (ISO 8601);
  updatedAt?: string (ISO 8601);
  deletedAt?: null | string (ISO 8601);
  id: string;
  name: string;
  slug: string;
  description: null | string;
  price: number;
  priceMinor: number;
  currency: string;
  billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
  intervalCount: number;
  trialDays: number;
  isActive: boolean | boolean;
  isPublic: boolean | boolean;
  isFree: boolean | boolean;
  sortOrder: number;
}
```

#### PATCH /api/v1/admin/plans/:id/status

Activate, deactivate or change public visibility of a plan.

Source: `src/modules/payments/plans.controller.ts` · `setStatus`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `isActive` (required) — `boolean`
- `isPublic` (optional) — `boolean \| undefined`

Example body

```json
{
  "isActive": true
}
```

**Response type**

```ts
{
  benefits: Array<{
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  features: Array<{
      id: string;
      planId: string;
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  metadata?: null | string | number | false | true | JsonObject | JsonArray;
  subscriptionCount?: number;
  createdAt?: string (ISO 8601);
  updatedAt?: string (ISO 8601);
  deletedAt?: null | string (ISO 8601);
  id: string;
  name: string;
  slug: string;
  description: null | string;
  price: number;
  priceMinor: number;
  currency: string;
  billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
  intervalCount: number;
  trialDays: number;
  isActive: boolean | boolean;
  isPublic: boolean | boolean;
  isFree: boolean | boolean;
  sortOrder: number;
}
```

### admin/scans

#### GET /api/v1/admin/scans

list.

Source: `src/modules/extraction/scan-sources.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `examinationTypeId` (optional) — `string \| undefined`
- `subjectId` (optional) — `string \| undefined`

**Response type**

```ts
Array<object>
```

#### POST /api/v1/admin/scans

Upload a licensed PDF, JPG, or PNG source document.

Source: `src/modules/extraction/scan-sources.controller.ts` · `upload`

Authentication: required by the route declarations.

Success status: `201`.

Upload: multipart form data, field `file`.

**Request body**

- `title` (required) — `string`
- `examinationTypeId` (required) — `string`
- `subjectId` (required) — `string`
- `sourceAuthorizationId` (required) — `string`
- `year` (required) — `number`
- `description` (optional) — `string \| undefined`

Example body

```json
{
  "title": "example",
  "examinationTypeId": "00000000-0000-4000-8000-000000000001",
  "subjectId": "00000000-0000-4000-8000-000000000001",
  "sourceAuthorizationId": "00000000-0000-4000-8000-000000000001",
  "year": 1
}
```

**Response type**

```ts
object
```

#### GET /api/v1/admin/scans/:id

get.

Source: `src/modules/extraction/scan-sources.controller.ts` · `get`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### GET /api/v1/admin/scans/:id/pages/:pageNumber

get Source Page.

Source: `src/modules/extraction/scan-sources.controller.ts` · `getSourcePage`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Path parameters** — `pageNumber`

`pageNumber: number`

**Response type**

```ts
void
```

#### POST /api/v1/admin/scans/authorizations

Record an admin attestation that a source may be processed and published.

Source: `src/modules/extraction/scan-sources.controller.ts` · `createAuthorization`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `name` (required) — `string`
- `publisher` (optional) — `string \| undefined`
- `sourceUrl` (optional) — `string \| undefined`
- `rightsHolder` (required) — `string`
- `licenseStatus` (required) — `ContentLicenseStatus`
- `licenseReference` (optional) — `string \| undefined`
- `permissionExpiresAt` (optional) — `string \| undefined`
- `permissionNotes` (required) — `string`

Example body

```json
{
  "name": "example",
  "rightsHolder": "example",
  "licenseStatus": "UNKNOWN",
  "permissionNotes": "example"
}
```

**Response type**

```ts
object
```

### admin/subscriptions

#### GET /api/v1/admin/subscriptions

Search and filter student subscriptions.

Source: `src/modules/payments/subscriptions.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (optional) — `number \| undefined`
- `limit` (optional) — `number \| undefined`
- `status` (optional) — `SubscriptionStatus \| undefined`
- `planId` (optional) — `string \| undefined`
- `userId` (optional) — `string \| undefined`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<{
      payments?: Array<object>;
      paymentCount?: number;
      user?: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
      priceSnapshot: number;
      priceSnapshotMinor: number;
      isCurrent: boolean | boolean;
      plan: object;
      id: string;
      status: "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      userId: string;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      cancellationReason: null | string;
      cancelledAt: null | string (ISO 8601);
      planId: string;
      startedAt: string (ISO 8601);
      currentPeriodStart: string (ISO 8601);
      currentPeriodEnd: string (ISO 8601);
      trialEndsAt: null | string (ISO 8601);
      endedAt: null | string (ISO 8601);
      cancelAtPeriodEnd: boolean | boolean;
      autoRenew: boolean | boolean;
      renewalCount: number;
      renewalAttempts: number;
      lastRenewedAt: null | string (ISO 8601);
      nextBillingAt: null | string (ISO 8601);
      gracePeriodEndsAt: null | string (ISO 8601);
      providerCustomerCode: null | string;
      providerSubscriptionCode: null | string;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/admin/subscriptions/:id

Get one subscription with student and payment history.

Source: `src/modules/payments/subscriptions.controller.ts` · `get`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  payments?: Array<{
      amount: number;
    }>;
  paymentCount?: number;
  user?: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
  priceSnapshot: number;
  priceSnapshotMinor: number;
  isCurrent: boolean | boolean;
  plan: {
    id: string;
    name: string;
    slug: string;
    description: null | string;
    price: number;
    currency: string;
    billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
    intervalCount: number;
    isActive: boolean | boolean;
    features: Array<object>;
  };
  id: string;
  status: "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  userId: string;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  cancellationReason: null | string;
  cancelledAt: null | string (ISO 8601);
  planId: string;
  startedAt: string (ISO 8601);
  currentPeriodStart: string (ISO 8601);
  currentPeriodEnd: string (ISO 8601);
  trialEndsAt: null | string (ISO 8601);
  endedAt: null | string (ISO 8601);
  cancelAtPeriodEnd: boolean | boolean;
  autoRenew: boolean | boolean;
  renewalCount: number;
  renewalAttempts: number;
  lastRenewedAt: null | string (ISO 8601);
  nextBillingAt: null | string (ISO 8601);
  gracePeriodEndsAt: null | string (ISO 8601);
  providerCustomerCode: null | string;
  providerSubscriptionCode: null | string;
}
```

#### POST /api/v1/admin/subscriptions/:id/cancel

Cancel a student subscription as an administrator.

Source: `src/modules/payments/subscriptions.controller.ts` · `cancel`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `reason` (optional) — `string \| undefined`
- `cancelAtPeriodEnd` (optional) — `boolean \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  payments?: Array<{
      amount: number;
    }>;
  paymentCount?: number;
  user?: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
  priceSnapshot: number;
  priceSnapshotMinor: number;
  isCurrent: boolean | boolean;
  plan: {
    id: string;
    name: string;
    slug: string;
    description: null | string;
    price: number;
    currency: string;
    billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
    intervalCount: number;
    isActive: boolean | boolean;
    features: Array<object>;
  };
  id: string;
  status: "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  userId: string;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  cancellationReason: null | string;
  cancelledAt: null | string (ISO 8601);
  planId: string;
  startedAt: string (ISO 8601);
  currentPeriodStart: string (ISO 8601);
  currentPeriodEnd: string (ISO 8601);
  trialEndsAt: null | string (ISO 8601);
  endedAt: null | string (ISO 8601);
  cancelAtPeriodEnd: boolean | boolean;
  autoRenew: boolean | boolean;
  renewalCount: number;
  renewalAttempts: number;
  lastRenewedAt: null | string (ISO 8601);
  nextBillingAt: null | string (ISO 8601);
  gracePeriodEndsAt: null | string (ISO 8601);
  providerCustomerCode: null | string;
  providerSubscriptionCode: null | string;
}
```

#### PATCH /api/v1/admin/subscriptions/:id/status

Update subscription status (activate, suspend, expire, fail, etc.).

Source: `src/modules/payments/subscriptions.controller.ts` · `updateStatus`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `status` (required) — `SubscriptionStatus`
- `reason` (optional) — `string \| undefined`

Example body

```json
{
  "status": "ACTIVE"
}
```

**Response type**

```ts
{
  payments?: Array<{
      amount: number;
    }>;
  paymentCount?: number;
  user?: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
  priceSnapshot: number;
  priceSnapshotMinor: number;
  isCurrent: boolean | boolean;
  plan: {
    id: string;
    name: string;
    slug: string;
    description: null | string;
    price: number;
    currency: string;
    billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
    intervalCount: number;
    isActive: boolean | boolean;
    features: Array<object>;
  };
  id: string;
  status: "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  userId: string;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  cancellationReason: null | string;
  cancelledAt: null | string (ISO 8601);
  planId: string;
  startedAt: string (ISO 8601);
  currentPeriodStart: string (ISO 8601);
  currentPeriodEnd: string (ISO 8601);
  trialEndsAt: null | string (ISO 8601);
  endedAt: null | string (ISO 8601);
  cancelAtPeriodEnd: boolean | boolean;
  autoRenew: boolean | boolean;
  renewalCount: number;
  renewalAttempts: number;
  lastRenewedAt: null | string (ISO 8601);
  nextBillingAt: null | string (ISO 8601);
  gracePeriodEndsAt: null | string (ISO 8601);
  providerCustomerCode: null | string;
  providerSubscriptionCode: null | string;
}
```

#### POST /api/v1/admin/subscriptions/expire-due

Expire active subscriptions whose paid period and grace period ended.

Source: `src/modules/payments/subscriptions.controller.ts` · `expireDue`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  expired: number;
}
```

#### GET /api/v1/admin/subscriptions/stats

Get subscription counts, active plans, revenue and refund summary.

Source: `src/modules/payments/subscriptions.controller.ts` · `stats`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  totalSubscriptions: number;
  byStatus: Record<string, number>;
  activeSubscriptions: number;
  activeByPlan: Array<{
      planId: string;
      name: null | string;
      slug: null | string;
      price: null | number;
      currency: null | string;
      activeCount: number;
    }>;
  subscriptionRevenue: Array<{
      currency: string;
      successfulPayments: number;
      grossAmount: number;
    }>;
  refunds: {
    count: number;
    amount: number;
  };
}
```

### auth

#### PATCH /api/v1/auth/change-password

Change the current user password and revoke all sessions.

Source: `src/modules/auth/auth.controller.ts` · `changePassword`

Authentication: required by the route declarations.

Success status: `200`.

**Request body**

- `currentPassword` (required) — `string`
- `newPassword` (required) — `string`

Example body

```json
{
  "currentPassword": "ExamplePassword123!",
  "newPassword": "ExamplePassword123!"
}
```

**Response type**

```ts
{
  message: string;
}
```

#### POST /api/v1/auth/forgot-password

Request a password reset email.

Source: `src/modules/auth/auth.controller.ts` · `forgotPassword`

Success status: `200`.

**Request body**

- `email` (required) — `string`

Example body

```json
{
  "email": "student@example.com"
}
```

**Response type**

```ts
{
  message: string;
}
```

#### POST /api/v1/auth/login

Log in and set HttpOnly authentication cookies.

Source: `src/modules/auth/auth.controller.ts` · `login`

Success status: `200`.

**Request body**

- `email` (required) — `string`
- `password` (required) — `string`

Example body

```json
{
  "email": "student@example.com",
  "password": "ExamplePassword123!"
}
```

**Response type**

```ts
{
  user: {
    permissions: Array<string>;
  };
  csrfToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}
```

#### POST /api/v1/auth/logout

Log out and revoke the current session.

Source: `src/modules/auth/auth.controller.ts` · `logout`

Authentication: required by the route declarations.

Success status: `204`.

**Response type**

```ts
void
```

#### GET /api/v1/auth/me

Get the currently authenticated user.

Source: `src/modules/auth/auth.controller.ts` · `me`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  id: string;
  status: "ACTIVE" | "PENDING_VERIFICATION" | "SUSPENDED" | "DISABLED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  role: "STUDENT" | "TEACHER" | "ADMIN";
  email: string;
  emailVerifiedAt: null | string (ISO 8601);
  firstName: string;
  lastName: string;
  phone: null | string;
  avatarMediaId: null | string;
  lastLoginAt: null | string (ISO 8601);
  permissions: Array<string>;
}
```

#### POST /api/v1/auth/refresh

Rotate the refresh token and issue a new access token.

Source: `src/modules/auth/auth.controller.ts` · `refresh`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  user: {
    permissions: Array<string>;
  };
  csrfToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}
```

#### POST /api/v1/auth/register

Register a student or teacher account.

Source: `src/modules/auth/auth.controller.ts` · `register`

Success status: `201`.

**Request body**

- `email` (required) — `string`
- `password` (required) — `string`
- `firstName` (required) — `string`
- `lastName` (required) — `string`
- `role` (optional) — `"STUDENT" \| "TEACHER" \| undefined`
- `phone` (optional) — `string \| undefined`

Example body

```json
{
  "email": "student@example.com",
  "password": "ExamplePassword123!",
  "firstName": "example",
  "lastName": "example"
}
```

**Response type**

```ts
{
  message: string;
  user: object;
}
```

#### POST /api/v1/auth/resend-verification

Resend the email verification link.

Source: `src/modules/auth/auth.controller.ts` · `resendVerification`

Success status: `200`.

**Request body**

- `email` (required) — `string`

Example body

```json
{
  "email": "student@example.com"
}
```

**Response type**

```ts
{
  message: string;
}
```

#### POST /api/v1/auth/reset-password

Reset the password using a one-time token.

Source: `src/modules/auth/auth.controller.ts` · `resetPassword`

Success status: `200`.

**Request body**

- `token` (required) — `string`
- `newPassword` (required) — `string`

Example body

```json
{
  "token": "example-token",
  "newPassword": "ExamplePassword123!"
}
```

**Response type**

```ts
{
  message: string;
}
```

#### POST /api/v1/auth/verify-email

Verify an email address using a one-time token.

Source: `src/modules/auth/auth.controller.ts` · `verifyEmail`

Success status: `200`.

**Request body**

- `token` (required) — `string`

Example body

```json
{
  "token": "example-token"
}
```

**Response type**

```ts
{
  message: string;
}
```

### blog

#### GET /api/v1/blog

List published articles with optional search, category, tag and sorting.

Source: `src/modules/blog/blog.controller.ts` · `listPublic`

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `search` (optional) — `string \| undefined`
- `category` (optional) — `string \| undefined`
- `tag` (optional) — `string \| undefined`
- `sort` (optional) — `"RECENT" \| "POPULAR" \| undefined`

**Response type**

```ts
{
  data: Array<{
      category: null | { id: string; slug: string; name: string; isActive: boolean; };
      tags: Array<{ id: string; slug: string; name: string; }>;
      coverMedia: null | object;
      commentCount: number;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### POST /api/v1/blog/:postId/comments

Comment on a published article (authenticated users).

Source: `src/modules/blog/blog.controller.ts` · `createComment`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `postId`

`postId: string`

**Request body**

- `content` (required) — `string`
- `parentId` (optional) — `string \| undefined`

Example body

```json
{
  "content": "example"
}
```

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "APPROVED" | "SPAM";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  moderatedById: null | string;
  moderatedAt: null | string (ISO 8601);
  content: string;
  authorId: string;
  postId: string;
  parentId: null | string;
  moderationNote: null | string;
}
```

#### GET /api/v1/blog/:slug

View a published article by slug.

Source: `src/modules/blog/blog.controller.ts` · `getPublicBySlug`

Success status: `200`.

**Path parameters** — `slug`

`slug: string`

**Response type**

```ts
{
  category: null | { id: string; slug: string; name: string; isActive: boolean; };
  tags: Array<{ id: string; slug: string; name: string; }>;
  coverMedia: null | object;
  commentCount: number;
}
```

#### GET /api/v1/blog/:slug/related

View related articles for a published article.

Source: `src/modules/blog/blog.controller.ts` · `getRelated`

Success status: `200`.

**Path parameters** — `slug`

`slug: string`

**Response type**

```ts
Array<object>
```

#### DELETE /api/v1/blog/comments/:commentId

Delete the authenticated user\u2019s own comment.

Source: `src/modules/blog/blog.controller.ts` · `deleteComment`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `commentId`

`commentId: string`

**Response type**

```ts
void
```

#### PATCH /api/v1/blog/comments/:commentId

Edit the authenticated user\u2019s own comment.

Source: `src/modules/blog/blog.controller.ts` · `updateComment`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `commentId`

`commentId: string`

**Request body**

- `content` (required) — `string`

Example body

```json
{
  "content": "example"
}
```

**Response type**

```ts
{
  id: string;
  status: "PENDING" | "REJECTED" | "APPROVED" | "SPAM";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
  moderatedById: null | string;
  moderatedAt: null | string (ISO 8601);
  content: string;
  authorId: string;
  postId: string;
  parentId: null | string;
  moderationNote: null | string;
}
```

#### POST /api/v1/blog/comments/:commentId/report

Report a comment as inappropriate.

Source: `src/modules/blog/blog.controller.ts` · `reportComment`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `commentId`

`commentId: string`

**Request body**

- `reason` (required) — `string`

Example body

```json
{
  "reason": "example"
}
```

**Response type**

```ts
object
```

### exam-attempts

#### GET /api/v1/exam-attempts/:id/result

result.

Source: `src/modules/cbt/exam-results.controller.ts` · `result`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  submittedAt: null | string (ISO 8601);
  timeSpentSeconds: number;
  attemptId: string;
  totalQuestions: number;
  score: string | number (decimal);
  maxScore: string | number (decimal);
  percentage: string | number (decimal);
  grade: null | string;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  passed: null | boolean | boolean;
  statistics: null | string | number | false | true | JsonObject | JsonArray;
  configurationSnapshot: null | string | number | false | true | JsonObject | JsonArray;
  computedAt: string (ISO 8601);
}
```

#### GET /api/v1/exam-attempts/:id/review

review.

Source: `src/modules/cbt/exam-results.controller.ts` · `review`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  result: {
    id: string;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    submittedAt: null | string (ISO 8601);
    timeSpentSeconds: number;
    attemptId: string;
    totalQuestions: number;
    score: string | number (decimal);
    maxScore: string | number (decimal);
    percentage: string | number (decimal);
    grade: null | string;
    correctCount: number;
    wrongCount: number;
    unansweredCount: number;
    passed: null | boolean | boolean;
    statistics: null | string | number | false | true | JsonObject | JsonArray;
    configurationSnapshot: null | string | number | false | true | JsonObject | JsonArray;
    computedAt: string (ISO 8601);
  };
  questions: Array<{
      id: null | string;
      stem: string;
      explanation: null | string;
      selectedOptionId: null | string;
      isCorrect: null | boolean | boolean;
      marksAwarded: number | string | number (decimal);
      options: Array<{ id: string; label: string; content: string; isCorrect: boolean; }>;
    }>;
}
```

### exam-history

#### GET /api/v1/exam-history

list.

Source: `src/modules/cbt/exam-history.controller.ts` · `list`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<object>
```

### examination-types

#### GET /api/v1/examination-types

List active examination types.

Source: `src/modules/examination-types/examination-types.controller.ts` · `listPublic`

Success status: `200`.

**Response type**

```ts
Array<object>
```

#### POST /api/v1/examination-types

Create an examination type.

Source: `src/modules/examination-types/examination-types.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `name` (required) — `string`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `sortOrder` (optional) — `number \| undefined`

Example body

```json
{
  "name": "example"
}
```

**Response type**

```ts
object
```

#### DELETE /api/v1/examination-types/:id

Deactivate an examination type.

Source: `src/modules/examination-types/examination-types.controller.ts` · `remove`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### GET /api/v1/examination-types/:id

Get an active examination type by id.

Source: `src/modules/examination-types/examination-types.controller.ts` · `getPublic`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### PATCH /api/v1/examination-types/:id

Update an examination type.

Source: `src/modules/examination-types/examination-types.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `name` (optional) — `string \| undefined`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `sortOrder` (optional) — `number \| undefined`

Example body

```json
{}
```

**Response type**

```ts
object
```

#### GET /api/v1/examination-types/admin

List all examination types including inactive ones.

Source: `src/modules/examination-types/examination-types.controller.ts` · `listAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<object>
```

#### GET /api/v1/examination-types/admin/:id

Get any examination type by id.

Source: `src/modules/examination-types/examination-types.controller.ts` · `getAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

### health

#### GET /api/v1/health

Check API health.

Source: `src/modules/health/health.controller.ts` · `getHealth`

Success status: `200`.

**Response type**

```ts
{
  status: "ok";
  service: string;
  timestamp: string;
  uptime: number;
}
```

### leaderboards

#### GET /api/v1/leaderboards

Get privacy-safe daily, weekly, monthly, all-time or challenge-specific leaderboard.

Source: `src/modules/gamification/leaderboards.controller.ts` · `leaderboard`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `scope` (required) — `"challenge" \| "daily" \| "weekly" \| "monthly" \| "all_time"`
- `challengeId` (optional) — `string \| undefined`
- `page` (required) — `number`
- `limit` (optional) — `number \| undefined`

**Response type**

```ts
{
  scope: string;
  challenge: {
    id: string;
    title: string;
    slug: string;
    status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
    startsAt: string (ISO 8601);
    endsAt: string (ISO 8601);
  };
  entries: Array<{
      rank: number;
      displayName: string;
      avatarUrl: null | string;
      score: number;
      correctCount: number;
      timeSpentSeconds: number;
      completedAt: null | string (ISO 8601);
      isCurrentUser: boolean | boolean;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
  currentUser: null | {
    rank: null | number;
    score: number;
    correctCount: number;
    timeSpentSeconds: number;
    hidden: boolean | boolean;
    optedOut: boolean | boolean;
  };
} | {
  scope: "daily" | "weekly" | "monthly" | "all_time";
  periodStart: null | string (ISO 8601);
  periodEnd: null | string (ISO 8601);
  label: string;
  entries: Array<{
      rank: number;
      displayName: string;
      avatarUrl: null | string;
      score: number;
      isCurrentUser: boolean | boolean;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
  currentUser: null | {
    rank: null | number;
    score: number;
    hidden: boolean | boolean;
    optedOut: boolean | boolean;
  };
}
```

#### GET /api/v1/leaderboards/challenges/:challengeId

Get a challenge-specific leaderboard.

Source: `src/modules/gamification/leaderboards.controller.ts` · `challengeLeaderboard`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `challengeId`

`challengeId: string`

**Query parameters**

- `scope` (required) — `"challenge" \| "daily" \| "weekly" \| "monthly" \| "all_time"`
- `challengeId` (optional) — `string \| undefined`
- `page` (required) — `number`
- `limit` (optional) — `number \| undefined`

**Response type**

```ts
{
  scope: string;
  challenge: {
    id: string;
    title: string;
    slug: string;
    status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
    startsAt: string (ISO 8601);
    endsAt: string (ISO 8601);
  };
  entries: Array<{
      rank: number;
      displayName: string;
      avatarUrl: null | string;
      score: number;
      correctCount: number;
      timeSpentSeconds: number;
      completedAt: null | string (ISO 8601);
      isCurrentUser: boolean | boolean;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
  currentUser: null | {
    rank: null | number;
    score: number;
    correctCount: number;
    timeSpentSeconds: number;
    hidden: boolean | boolean;
    optedOut: boolean | boolean;
  };
}
```

### media

#### POST /api/v1/media

Upload a validated media asset (metadata stored in PostgreSQL, bytes in storage).

Source: `src/modules/media/media.controller.ts` · `upload`

Authentication: required by the route declarations.

Success status: `201`.

Upload: multipart form data, field `file`.

**Request body**

- `altText` (optional) — `string \| undefined`
- `isExclusive` (optional) — `boolean \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  id: string;
  storageProvider: "LOCAL" | "S3" | "R2" | "GCS" | "AZURE_BLOB" | "SUPABASE";
  bucket: string;
  objectKey: string;
  publicUrl: null | string;
  mimeType: string;
  sizeBytes: number;
  width: null | number;
  height: null | number;
  checksum: null | string;
  altText: null | string;
  isExclusive: boolean | boolean;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  uploadedById: string;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
}
```

#### DELETE /api/v1/media/:id

Deactivate a media asset.

Source: `src/modules/media/media.controller.ts` · `remove`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### GET /api/v1/media/:id

Stream a media asset. Published question media is public; private media requires media:read or uploader access..

Source: `src/modules/media/media.controller.ts` · `getFile`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### GET /api/v1/media/:id/meta

Get media asset metadata (requires media:read).

Source: `src/modules/media/media.controller.ts` · `getMetadata`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  id: string;
  storageProvider: "LOCAL" | "S3" | "R2" | "GCS" | "AZURE_BLOB" | "SUPABASE";
  bucket: string;
  objectKey: string;
  publicUrl: null | string;
  mimeType: string;
  sizeBytes: number;
  width: null | number;
  height: null | number;
  checksum: null | string;
  altText: null | string;
  isExclusive: boolean | boolean;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  uploadedById: string;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  deletedAt: null | string (ISO 8601);
}
```

### payments

#### GET /api/v1/payments

List the authenticated student payment history with references and statuses.

Source: `src/modules/payments/payments.controller.ts` · `listOwn`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (optional) — `number \| undefined`
- `limit` (optional) — `number \| undefined`
- `status` (optional) — `PaymentStatus \| undefined`
- `verificationStatus` (optional) — `PaymentVerificationStatus \| undefined`
- `provider` (optional) — `PaymentProvider \| undefined`
- `purpose` (optional) — `PaymentPurpose \| undefined`
- `currency` (optional) — `string \| undefined`
- `userId` (optional) — `string \| undefined`
- `search` (optional) — `string \| undefined`
- `from` (optional) — `string \| undefined`
- `to` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<{
      id: string;
      reference: string;
      userId: string;
      planId: null | string;
      subscriptionId: null | string;
      lessonBookingId: null | string;
      provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
      providerReference: null | string;
      purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
      amount: number;
      amountMinor: number;
      currency: string;
      status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
      verifiedAt: null | string (ISO 8601);
      verifiedAmount: null | number;
      verifiedCurrency: null | string;
      initiatedAt: string (ISO 8601);
      paidAt: null | string (ISO 8601);
      failedAt: null | string (ISO 8601);
      failureReason: null | string;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      plan: null | object;
      subscription: null | object;
      lessonBooking: null | object;
      refunds: Array<object | object>;
      receiptAvailable: boolean | boolean;
    } | {
      user: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
      webhookEvents: Array<object>;
      teacherEarning: null | object;
      id: string;
      reference: string;
      userId: string;
      planId: null | string;
      subscriptionId: null | string;
      lessonBookingId: null | string;
      provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
      providerReference: null | string;
      purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
      amount: number;
      amountMinor: number;
      currency: string;
      status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
      verifiedAt: null | string (ISO 8601);
      verifiedAmount: null | number;
      verifiedCurrency: null | string;
      initiatedAt: string (ISO 8601);
      paidAt: null | string (ISO 8601);
      failedAt: null | string (ISO 8601);
      failureReason: null | string;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      plan: null | object;
      subscription: null | object;
      lessonBooking: null | object;
      refunds: Array<object | object>;
      receiptAvailable: boolean | boolean;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/payments/:idOrReference

Get details of one owned payment transaction.

Source: `src/modules/payments/payments.controller.ts` · `getOwn`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `idOrReference`

`idOrReference: string`

**Response type**

```ts
{
  id: string;
  reference: string;
  userId: string;
  planId: null | string;
  subscriptionId: null | string;
  lessonBookingId: null | string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  providerReference: null | string;
  purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
  amount: number;
  amountMinor: number;
  currency: string;
  status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
  verifiedAt: null | string (ISO 8601);
  verifiedAmount: null | number;
  verifiedCurrency: null | string;
  initiatedAt: string (ISO 8601);
  paidAt: null | string (ISO 8601);
  failedAt: null | string (ISO 8601);
  failureReason: null | string;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  plan: null | {
    id: string;
    slug: string;
    description: null | string;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    deletedAt: null | string (ISO 8601);
    name: string;
    price: string | number (decimal);
    currency: string;
    isActive: boolean | boolean;
    sortOrder: number;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
    intervalCount: number;
    trialDays: number;
    isPublic: boolean | boolean;
  };
  subscription: null | object;
  lessonBooking: null | {
    id: string;
    status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    currency: string;
    lessonId: string;
    studentId: string;
    scheduledStartAt: string (ISO 8601);
    scheduledEndAt: string (ISO 8601);
    rescheduledFromAt: null | string (ISO 8601);
    paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    idempotencyKey: null | string;
    paymentExpiresAt: null | string (ISO 8601);
    priceSnapshot: string | number (decimal);
    studentNotes: null | string;
    cancellationReason: null | string;
    meetingUrl: null | string;
    meetingPasscode: null | string;
    cancelledAt: null | string (ISO 8601);
    completedAt: null | string (ISO 8601);
  };
  refunds: Array<{
      amount: number;
      amountMinor: number;
    } | {
      amount: number;
      amountMinor: number;
      id: string;
      status: "PENDING" | "CANCELLED" | "PROCESSING" | "SUCCESSFUL" | "FAILED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      verifiedAt: null | string (ISO 8601);
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      idempotencyKey: null | string;
      provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
      failureReason: null | string;
      reason: null | string;
      requestedById: null | string;
      processedAt: null | string (ISO 8601);
      paymentId: string;
      providerRefundReference: null | string;
      requestedAt: string (ISO 8601);
    }>;
  receiptAvailable: boolean | boolean;
} | {
  user: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
  webhookEvents: Array<object>;
  teacherEarning: null | {
    grossAmount: number;
    platformCommissionAmount: number;
    netAmount: number;
    commissionRate: number;
    id: string;
    status: "PENDING" | "CANCELLED" | "AVAILABLE" | "PAID" | "HELD";
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    teacherProfileId: string;
    currency: string;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    lessonBookingId: null | string;
    paidAt: null | string (ISO 8601);
    paymentId: string;
    payoutReference: null | string;
    availableAt: null | string (ISO 8601);
  };
  id: string;
  reference: string;
  userId: string;
  planId: null | string;
  subscriptionId: null | string;
  lessonBookingId: null | string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  providerReference: null | string;
  purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
  amount: number;
  amountMinor: number;
  currency: string;
  status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
  verifiedAt: null | string (ISO 8601);
  verifiedAmount: null | number;
  verifiedCurrency: null | string;
  initiatedAt: string (ISO 8601);
  paidAt: null | string (ISO 8601);
  failedAt: null | string (ISO 8601);
  failureReason: null | string;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  plan: null | {
    id: string;
    slug: string;
    description: null | string;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    deletedAt: null | string (ISO 8601);
    name: string;
    price: string | number (decimal);
    currency: string;
    isActive: boolean | boolean;
    sortOrder: number;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
    intervalCount: number;
    trialDays: number;
    isPublic: boolean | boolean;
  };
  subscription: null | object;
  lessonBooking: null | {
    id: string;
    status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    currency: string;
    lessonId: string;
    studentId: string;
    scheduledStartAt: string (ISO 8601);
    scheduledEndAt: string (ISO 8601);
    rescheduledFromAt: null | string (ISO 8601);
    paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    idempotencyKey: null | string;
    paymentExpiresAt: null | string (ISO 8601);
    priceSnapshot: string | number (decimal);
    studentNotes: null | string;
    cancellationReason: null | string;
    meetingUrl: null | string;
    meetingPasscode: null | string;
    cancelledAt: null | string (ISO 8601);
    completedAt: null | string (ISO 8601);
  };
  refunds: Array<{
      amount: number;
      amountMinor: number;
    } | {
      amount: number;
      amountMinor: number;
      id: string;
      status: "PENDING" | "CANCELLED" | "PROCESSING" | "SUCCESSFUL" | "FAILED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      verifiedAt: null | string (ISO 8601);
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      idempotencyKey: null | string;
      provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
      failureReason: null | string;
      reason: null | string;
      requestedById: null | string;
      processedAt: null | string (ISO 8601);
      paymentId: string;
      providerRefundReference: null | string;
      requestedAt: string (ISO 8601);
    }>;
  receiptAvailable: boolean | boolean;
}
```

#### GET /api/v1/payments/:idOrReference/receipt

Get a receipt payload for one owned successful payment.

Source: `src/modules/payments/payments.controller.ts` · `getReceipt`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `idOrReference`

`idOrReference: string`

**Response type**

```ts
{
  receiptNumber: string;
  issuedAt: string (ISO 8601);
  reference: string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  providerReference: null | string;
  status: "NOT_REQUIRED" | "SUCCESSFUL";
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
  currency: string;
  amount: number;
  amountMinor: number;
  purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
  customer: null | { id: string; email: string; firstName: string; lastName: string; };
  lineItems: Array<{
      description: string;
      quantity: number;
      unitAmount: number;
      total: number;
    }>;
  refunds: Array<object>;
  subscriptionId: null | string;
  lessonBookingId: null | string;
}
```

#### POST /api/v1/payments/initialize

Initialize a subscription or lesson-booking payment server-side and return the provider checkout URL.

Source: `src/modules/payments/payments.controller.ts` · `initialize`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `planId` (optional) — `string \| undefined`
- `lessonBookingId` (optional) — `string \| undefined`
- `provider` (optional) — `"PAYSTACK" \| "FLUTTERWAVE" \| undefined`
- `description` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  subscription?: unknown;
  reference: string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  providerReference: null | string;
  authorizationUrl: null | string;
  accessCode: null | string;
  payment: {
    id: string;
    reference: string;
    userId: string;
    planId: null | string;
    subscriptionId: null | string;
    lessonBookingId: null | string;
    provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
    providerReference: null | string;
    purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
    amount: number;
    amountMinor: number;
    currency: string;
    status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
    verifiedAt: null | string (ISO 8601);
    verifiedAmount: null | number;
    verifiedCurrency: null | string;
    initiatedAt: string (ISO 8601);
    paidAt: null | string (ISO 8601);
    failedAt: null | string (ISO 8601);
    failureReason: null | string;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    plan: null | {
      id: string;
      slug: string;
      description: null | string;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      deletedAt: null | string (ISO 8601);
      name: string;
      price: string | number (decimal);
      currency: string;
      isActive: boolean | boolean;
      sortOrder: number;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
      intervalCount: number;
      trialDays: number;
      isPublic: boolean | boolean;
    };
    subscription: null | object;
    lessonBooking: null | {
      id: string;
      status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      lessonId: string;
      studentId: string;
      scheduledStartAt: string (ISO 8601);
      scheduledEndAt: string (ISO 8601);
      rescheduledFromAt: null | string (ISO 8601);
      paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      idempotencyKey: null | string;
      paymentExpiresAt: null | string (ISO 8601);
      priceSnapshot: string | number (decimal);
      studentNotes: null | string;
      cancellationReason: null | string;
      meetingUrl: null | string;
      meetingPasscode: null | string;
      cancelledAt: null | string (ISO 8601);
      completedAt: null | string (ISO 8601);
    };
    refunds: Array<object | object>;
    receiptAvailable: boolean | boolean;
  } | {
    user: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
    webhookEvents: Array<object>;
    teacherEarning: null | {
      grossAmount: number;
      platformCommissionAmount: number;
      netAmount: number;
      commissionRate: number;
      id: string;
      status: "PENDING" | "CANCELLED" | "AVAILABLE" | "PAID" | "HELD";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      teacherProfileId: string;
      currency: string;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      lessonBookingId: null | string;
      paidAt: null | string (ISO 8601);
      paymentId: string;
      payoutReference: null | string;
      availableAt: null | string (ISO 8601);
    };
    id: string;
    reference: string;
    userId: string;
    planId: null | string;
    subscriptionId: null | string;
    lessonBookingId: null | string;
    provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
    providerReference: null | string;
    purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
    amount: number;
    amountMinor: number;
    currency: string;
    status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
    verifiedAt: null | string (ISO 8601);
    verifiedAmount: null | number;
    verifiedCurrency: null | string;
    initiatedAt: string (ISO 8601);
    paidAt: null | string (ISO 8601);
    failedAt: null | string (ISO 8601);
    failureReason: null | string;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    plan: null | {
      id: string;
      slug: string;
      description: null | string;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      deletedAt: null | string (ISO 8601);
      name: string;
      price: string | number (decimal);
      currency: string;
      isActive: boolean | boolean;
      sortOrder: number;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
      intervalCount: number;
      trialDays: number;
      isPublic: boolean | boolean;
    };
    subscription: null | object;
    lessonBooking: null | {
      id: string;
      status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      lessonId: string;
      studentId: string;
      scheduledStartAt: string (ISO 8601);
      scheduledEndAt: string (ISO 8601);
      rescheduledFromAt: null | string (ISO 8601);
      paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      idempotencyKey: null | string;
      paymentExpiresAt: null | string (ISO 8601);
      priceSnapshot: string | number (decimal);
      studentNotes: null | string;
      cancellationReason: null | string;
      meetingUrl: null | string;
      meetingPasscode: null | string;
      cancelledAt: null | string (ISO 8601);
      completedAt: null | string (ISO 8601);
    };
    refunds: Array<object | object>;
    receiptAvailable: boolean | boolean;
  };
}
```

#### POST /api/v1/payments/verify

Verify an owned payment independently with the payment provider and activate paid services on success.

Source: `src/modules/payments/payments.controller.ts` · `verify`

Authentication: required by the route declarations.

Success status: `200`.

**Request body**

- `reference` (required) — `string`

Example body

```json
{
  "reference": "example"
}
```

**Response type**

```ts
{ verified: boolean; ignored: boolean; providerStatus: PaymentStatus; payment: { id: string; reference: string; userId: string; planId: string | null; subscriptionId: string | null
```

### plans

#### GET /api/v1/plans

Browse active public subscription plans and their benefits.

Source: `src/modules/payments/plans.controller.ts` · `listPublic`

Success status: `200`.

**Query parameters**

- `page` (optional) — `number \| undefined`
- `limit` (optional) — `number \| undefined`
- `search` (optional) — `string \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `isPublic` (optional) — `boolean \| undefined`
- `currency` (optional) — `string \| undefined`
- `billingInterval` (optional) — `BillingInterval \| undefined`

**Response type**

```ts
{
  data: Array<{
      benefits: Array<object>;
      features: Array<object>;
      metadata?: null | string | number | false | true | JsonObject | JsonArray;
      subscriptionCount?: number;
      createdAt?: string (ISO 8601);
      updatedAt?: string (ISO 8601);
      deletedAt?: null | string (ISO 8601);
      id: string;
      name: string;
      slug: string;
      description: null | string;
      price: number;
      priceMinor: number;
      currency: string;
      billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
      intervalCount: number;
      trialDays: number;
      isActive: boolean | boolean;
      isPublic: boolean | boolean;
      isFree: boolean | boolean;
      sortOrder: number;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/plans/:idOrSlug

View a public subscription plan by id or slug.

Source: `src/modules/payments/plans.controller.ts` · `getPublic`

Success status: `200`.

**Path parameters** — `idOrSlug`

`idOrSlug: string`

**Response type**

```ts
{
  benefits: Array<{
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  features: Array<{
      id: string;
      planId: string;
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
      config: null | string | number | false | true | JsonObject | JsonArray;
    }>;
  metadata?: null | string | number | false | true | JsonObject | JsonArray;
  subscriptionCount?: number;
  createdAt?: string (ISO 8601);
  updatedAt?: string (ISO 8601);
  deletedAt?: null | string (ISO 8601);
  id: string;
  name: string;
  slug: string;
  description: null | string;
  price: number;
  priceMinor: number;
  currency: string;
  billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
  intervalCount: number;
  trialDays: number;
  isActive: boolean | boolean;
  isPublic: boolean | boolean;
  isFree: boolean | boolean;
  sortOrder: number;
}
```

### questions

#### GET /api/v1/questions

List published questions with pagination and filters (premium past-question papers require an active subscription with premium past-question access).

Source: `src/modules/questions/questions.controller.ts` · `listPublic`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `examinationTypeId` (optional) — `string \| undefined`
- `subjectId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`
- `subtopicId` (optional) — `string \| undefined`
- `year` (optional) — `number \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`
- `questionType` (optional) — `QuestionType \| undefined`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<{
      imageMedia: null | object;
      topics: Array<{ id: string; slug: string; name: string; }>;
      options: Array<object>;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### POST /api/v1/questions

Create a draft question with options and an optional explanation.

Source: `src/modules/questions/questions.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `examinationTypeId` (optional) — `string \| null \| undefined`
- `subjectId` (required) — `string`
- `topicId` (optional) — `string \| null \| undefined`
- `subtopicId` (optional) — `string \| null \| undefined`
- `topicIds` (optional) — `string[] \| undefined`
- `pastQuestionPaperId` (optional) — `string \| null \| undefined`
- `stem` (required) — `string`
- `passageText` (optional) — `string \| null \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`
- `questionType` (optional) — `QuestionType \| undefined`
- `source` (optional) — `QuestionSource \| undefined`
- `sourceReference` (optional) — `string \| null \| undefined`
- `examinationYear` (optional) — `number \| null \| undefined`
- `imageMediaId` (optional) — `string \| null \| undefined`
- `options` (required) — `QuestionOptionInputDto[]`
- `explanation` (optional) — `QuestionExplanationInputDto \| null \| undefined`

Example body

```json
{
  "subjectId": "00000000-0000-4000-8000-000000000001",
  "stem": "example",
  "options": []
}
```

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### DELETE /api/v1/questions/:id

Soft-delete and archive a question.

Source: `src/modules/questions/questions.controller.ts` · `remove`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### GET /api/v1/questions/:id

Get a published question without correct answers or explanation.

Source: `src/modules/questions/questions.controller.ts` · `getPublic`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
}
```

#### PATCH /api/v1/questions/:id

Update a question, its options and explanation without altering CBT snapshots.

Source: `src/modules/questions/questions.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `examinationTypeId` (optional) — `string \| null \| undefined`
- `subjectId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| null \| undefined`
- `subtopicId` (optional) — `string \| null \| undefined`
- `topicIds` (optional) — `string[] \| undefined`
- `pastQuestionPaperId` (optional) — `string \| null \| undefined`
- `stem` (optional) — `string \| undefined`
- `passageText` (optional) — `string \| null \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`
- `questionType` (optional) — `QuestionType \| undefined`
- `source` (optional) — `QuestionSource \| undefined`
- `sourceReference` (optional) — `string \| null \| undefined`
- `examinationYear` (optional) — `number \| null \| undefined`
- `imageMediaId` (optional) — `string \| null \| undefined`
- `options` (optional) — `QuestionOptionInputDto[] \| undefined`
- `explanation` (optional) — `QuestionExplanationInputDto \| null \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### POST /api/v1/questions/:id/approve

Approve a question submitted for review.

Source: `src/modules/questions/questions.controller.ts` · `approve`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### POST /api/v1/questions/:id/archive

Archive a question.

Source: `src/modules/questions/questions.controller.ts` · `archive`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### DELETE /api/v1/questions/:id/explanation

Delete the explanation for a question.

Source: `src/modules/questions/questions.controller.ts` · `deleteExplanation`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### GET /api/v1/questions/:id/explanation

Get the explanation for a published question (premium past-question papers require an active subscription).

Source: `src/modules/questions/questions.controller.ts` · `getExplanation`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
}
```

#### PUT /api/v1/questions/:id/explanation

Create or update the explanation for a question.

Source: `src/modules/questions/questions.controller.ts` · `upsertExplanation`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `content` (required) — `string`
- `imageMediaId` (optional) — `string \| null \| undefined`

Example body

```json
{
  "content": "example"
}
```

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
}
```

#### PUT /api/v1/questions/:id/options

Replace all options for a question with validation.

Source: `src/modules/questions/questions.controller.ts` · `replaceOptions`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `options` (required) — `QuestionOptionInputDto[]`

Example body

```json
{
  "options": []
}
```

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### POST /api/v1/questions/:id/publish

Publish a question to the public question bank.

Source: `src/modules/questions/questions.controller.ts` · `publish`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### POST /api/v1/questions/:id/reject

Reject a question submitted for review.

Source: `src/modules/questions/questions.controller.ts` · `reject`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### PATCH /api/v1/questions/:id/status

Change question publication status. Required permission depends on the target status (update/review/publish/archive)..

Source: `src/modules/questions/questions.controller.ts` · `updateStatus`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `status` (required) — `QuestionStatus`

Example body

```json
{
  "status": "DRAFT"
}
```

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### POST /api/v1/questions/:id/submit-review

Submit a question for review.

Source: `src/modules/questions/questions.controller.ts` · `submitForReview`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### GET /api/v1/questions/admin

List all questions including unpublished ones (requires questions:read).

Source: `src/modules/questions/questions.controller.ts` · `listAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `publicationStatus` (optional) — `QuestionStatus \| undefined`
- `status` (optional) — `QuestionStatus \| undefined`
- `page` (required) — `number`
- `limit` (required) — `number`
- `examinationTypeId` (optional) — `string \| undefined`
- `subjectId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`
- `subtopicId` (optional) — `string \| undefined`
- `year` (optional) — `number \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`
- `questionType` (optional) — `QuestionType \| undefined`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<{
      imageMedia: null | object;
      topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
      options: Array<object>;
      explanation: null | object;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/questions/admin/:id

Get any question with answers and explanation (requires questions:read).

Source: `src/modules/questions/questions.controller.ts` · `getAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
  explanation: null | {
    imageMedia: null | {
      url: string;
    };
  };
}
```

#### POST /api/v1/questions/bulk

Create multiple draft questions atomically (all-or-nothing transaction).

Source: `src/modules/questions/questions.controller.ts` · `bulkCreate`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `questions` (required) — `CreateQuestionDto[]`

Example body

```json
{
  "questions": []
}
```

**Response type**

```ts
{
  count: number;
  items: Array<{
      imageMedia: null | object;
      topics: Array<{ id: string; slug: string; name: string; isActive: boolean; }>;
      options: Array<object>;
      explanation: null | object;
    }>;
}
```

#### GET /api/v1/questions/random

Get one random published question matching optional filters (no answers).

Source: `src/modules/questions/questions.controller.ts` · `getRandom`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `examinationTypeId` (optional) — `string \| undefined`
- `subjectId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`
- `subtopicId` (optional) — `string \| undefined`
- `year` (optional) — `number \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`
- `questionType` (optional) — `QuestionType \| undefined`

**Response type**

```ts
{
  imageMedia: null | {
    url: string;
  };
  topics: Array<{ id: string; slug: string; name: string; }>;
  options: Array<{
      imageMedia: null | object;
    }>;
}
```

#### GET /api/v1/questions/search

Search published question text.

Source: `src/modules/questions/questions.controller.ts` · `search`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `q` (optional) — `string \| undefined`
- `page` (required) — `number`
- `limit` (required) — `number`
- `examinationTypeId` (optional) — `string \| undefined`
- `subjectId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`
- `subtopicId` (optional) — `string \| undefined`
- `year` (optional) — `number \| undefined`
- `difficulty` (optional) — `QuestionDifficulty \| undefined`
- `questionType` (optional) — `QuestionType \| undefined`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<{
      imageMedia: null | object;
      topics: Array<{ id: string; slug: string; name: string; }>;
      options: Array<object>;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

### students/me

#### GET /api/v1/students/me/analytics

Get performance analytics from completed exam results.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `analytics`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  totals: {
    completedExams: number;
    correct: number;
    incorrect: number;
    unanswered: number;
    timeSpentSeconds: number;
    averageScore: null | number;
  };
  byExaminationType: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  bySubject: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  byTopic: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  strongestSubjects: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  weakestSubjects: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  areasForImprovement: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  scoreTrend: Array<{
      date: string;
      exams: number;
      averageScore: number;
    }>;
  trendDirection: string;
}
```

#### GET /api/v1/students/me/analytics/advanced

Get premium advanced analytics (requires an active plan with advanced_analytics).

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `advancedAnalytics`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  premium: {
    generatedAt: string;
    feature: string;
    insight: string;
  };
  totals: {
    completedExams: number;
    correct: number;
    incorrect: number;
    unanswered: number;
    timeSpentSeconds: number;
    averageScore: null | number;
  };
  byExaminationType: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  bySubject: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  byTopic: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  strongestSubjects: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  weakestSubjects: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  areasForImprovement: Array<{
      id: string;
      name: string;
      completedExams: number;
      questions: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      averageScore: number;
      timeSpentSeconds: number;
    }>;
  scoreTrend: Array<{
      date: string;
      exams: number;
      averageScore: number;
    }>;
  trendDirection: string;
}
```

#### GET /api/v1/students/me/bookmarks

bookmarks.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `bookmarks`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `examinationTypeId` (optional) — `string \| undefined`
- `subjectId` (optional) — `string \| undefined`
- `topicId` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<object>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### DELETE /api/v1/students/me/bookmarks/:questionId

remove Bookmark.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `removeBookmark`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `questionId`

`questionId: string`

**Response type**

```ts
{
  questionId: string;
  removed: boolean | boolean;
}
```

#### POST /api/v1/students/me/bookmarks/:questionId

Bookmark a published question for the authenticated student.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `addBookmark`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `questionId`

`questionId: string`

**Response type**

```ts
{ id: string; createdAt: Date; questionId: string; }
```

#### GET /api/v1/students/me/dashboard

Get the authenticated student dashboard and recent learning activity.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `dashboard`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  summary: {
    totalExamsAttempted: number;
    averageScore: null | number;
    highestScore: null | number;
  };
  recentAttempts: Array<object>;
  scoreTrend: Array<{
      date: string;
      exams: number;
      averageScore: number;
    }>;
  studyActivity: Array<{
      attemptsStarted: number;
      attemptsCompleted: number;
      timeSpentSeconds: number;
      date: string;
    }>;
  bookmarks: Array<object>;
  currentStudyPlan: null | {
    targetScore: null | number;
    progress: {
      totalTasks: number;
      completedTasks: number;
      outstandingTasks: number;
      targetQuestions: number;
      completedQuestions: number;
    };
    id: string;
    title: string;
    description: null | string;
    status: "ACTIVE" | "ARCHIVED" | "COMPLETED" | "PAUSED";
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    examinationTypeId: null | string;
    userId: string;
    startDate: string (ISO 8601);
    endDate: string (ISO 8601);
    dailyQuestionGoal: number;
  };
  achievements: Array<object>;
}
```

#### GET /api/v1/students/me/recommendations

Get rule-based learning suggestions from completed exam results.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `recommendations`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  generatedAt: string (ISO 8601);
  reviewAreas: Array<{
      subject: string;
      averageScore: number;
      completedQuestions: number;
    } | {
      topic: string;
      averageScore: number;
      completedQuestions: number;
    }>;
  recommendedQuestions: Array<never> | Array<object>;
  practiceExaminations: Array<never> | Array<object>;
  performanceDirection: string;
  messages: Array<string>;
}
```

#### GET /api/v1/students/me/study-plans

list Study Plans.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `listStudyPlans`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<{
    id: string;
    title: string;
    description: null | string;
    status: "ACTIVE" | "ARCHIVED" | "COMPLETED" | "PAUSED";
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    examinationTypeId: null | string;
    userId: string;
    startDate: string (ISO 8601);
    endDate: string (ISO 8601);
    targetScore: null | string | number (decimal);
    dailyQuestionGoal: number;
  }>
```

#### POST /api/v1/students/me/study-plans

create Study Plan.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `createStudyPlan`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `title` (required) — `string`
- `description` (optional) — `string \| undefined`
- `examinationTypeId` (optional) — `string \| null \| undefined`
- `startDate` (required) — `string`
- `endDate` (required) — `string`
- `targetScore` (optional) — `number \| null \| undefined`
- `dailyQuestionGoal` (optional) — `number \| undefined`
- `status` (optional) — `StudyPlanStatus \| undefined`

Example body

```json
{
  "title": "example",
  "startDate": "2026-01-15T10:00:00.000Z",
  "endDate": "2026-01-15T10:00:00.000Z"
}
```

**Response type**

```ts
{
  id: string;
  title: string;
  description: null | string;
  status: "ACTIVE" | "ARCHIVED" | "COMPLETED" | "PAUSED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  examinationTypeId: null | string;
  userId: string;
  startDate: string (ISO 8601);
  endDate: string (ISO 8601);
  targetScore: null | string | number (decimal);
  dailyQuestionGoal: number;
}
```

#### DELETE /api/v1/students/me/study-plans/:planId

delete Study Plan.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `deleteStudyPlan`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `planId`

`planId: string`

**Response type**

```ts
{
  id: string;
  deleted: boolean | boolean;
}
```

#### GET /api/v1/students/me/study-plans/:planId

get Study Plan.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `getStudyPlan`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `planId`

`planId: string`

**Response type**

```ts
{
  id: string;
  title: string;
  description: null | string;
  status: "ACTIVE" | "ARCHIVED" | "COMPLETED" | "PAUSED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  examinationTypeId: null | string;
  userId: string;
  startDate: string (ISO 8601);
  endDate: string (ISO 8601);
  targetScore: null | string | number (decimal);
  dailyQuestionGoal: number;
}
```

#### PATCH /api/v1/students/me/study-plans/:planId

update Study Plan.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `updateStudyPlan`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `planId`

`planId: string`

**Request body**

- `title` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `examinationTypeId` (optional) — `string \| null \| undefined`
- `startDate` (optional) — `string \| undefined`
- `endDate` (optional) — `string \| undefined`
- `targetScore` (optional) — `number \| null \| undefined`
- `dailyQuestionGoal` (optional) — `number \| undefined`
- `status` (optional) — `StudyPlanStatus \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  id: string;
  title: string;
  description: null | string;
  status: "ACTIVE" | "ARCHIVED" | "COMPLETED" | "PAUSED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  examinationTypeId: null | string;
  userId: string;
  startDate: string (ISO 8601);
  endDate: string (ISO 8601);
  targetScore: null | string | number (decimal);
  dailyQuestionGoal: number;
}
```

#### POST /api/v1/students/me/study-plans/:planId/tasks

add Study Task.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `addStudyTask`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `planId`

`planId: string`

**Request body**

- `title` (required) — `string`
- `scheduledDate` (required) — `string`
- `subjectId` (optional) — `string \| null \| undefined`
- `topicId` (optional) — `string \| null \| undefined`
- `subtopicId` (optional) — `string \| null \| undefined`
- `targetQuestionCount` (optional) — `number \| undefined`
- `notes` (optional) — `string \| undefined`
- `status` (optional) — `StudyPlanItemStatus \| undefined`
- `completedQuestionCount` (optional) — `number \| undefined`

Example body

```json
{
  "title": "example",
  "scheduledDate": "2026-01-15T10:00:00.000Z"
}
```

**Response type**

```ts
{
  id: string;
  title: null | string;
  status: "PENDING" | "COMPLETED" | "IN_PROGRESS" | "SKIPPED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  subjectId: null | string;
  topicId: null | string;
  subtopicId: null | string;
  notes: null | string;
  scheduledDate: string (ISO 8601);
  studyPlanId: string;
  targetQuestionCount: number;
  completedQuestionCount: number;
}
```

#### DELETE /api/v1/students/me/study-plans/:planId/tasks/:taskId

delete Study Task.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `deleteStudyTask`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `planId`

`planId: string`

**Path parameters** — `taskId`

`taskId: string`

**Response type**

```ts
{
  id: string;
  deleted: boolean | boolean;
}
```

#### PATCH /api/v1/students/me/study-plans/:planId/tasks/:taskId

update Study Task.

Source: `src/modules/student-dashboard/student-dashboard.controller.ts` · `updateStudyTask`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `planId`

`planId: string`

**Path parameters** — `taskId`

`taskId: string`

**Request body**

- `title` (optional) — `string \| undefined`
- `scheduledDate` (optional) — `string \| undefined`
- `subjectId` (optional) — `string \| null \| undefined`
- `topicId` (optional) — `string \| null \| undefined`
- `subtopicId` (optional) — `string \| null \| undefined`
- `targetQuestionCount` (optional) — `number \| undefined`
- `notes` (optional) — `string \| undefined`
- `status` (optional) — `StudyPlanItemStatus \| undefined`
- `completedQuestionCount` (optional) — `number \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  id: string;
  title: null | string;
  status: "PENDING" | "COMPLETED" | "IN_PROGRESS" | "SKIPPED";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  subjectId: null | string;
  topicId: null | string;
  subtopicId: null | string;
  notes: null | string;
  scheduledDate: string (ISO 8601);
  studyPlanId: string;
  targetQuestionCount: number;
  completedQuestionCount: number;
}
```

### students/me/gamification

#### GET /api/v1/students/me/gamification/badges

List badges earned by the authenticated student.

Source: `src/modules/gamification/student-gamification.controller.ts` · `badges`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  earned: Array<{
      id: string;
      badgeId: string;
      name: string;
      slug: string;
      description: null | string;
      iconUrl: null | string;
      awardedAt: string (ISO 8601);
      awardReason: null | string;
    }>;
  total: number;
}
```

#### GET /api/v1/students/me/gamification/challenges

Browse active, upcoming and completed challenges.

Source: `src/modules/gamification/student-gamification.controller.ts` · `listChallenges`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `status` (required) — `"all" \| "active" \| "upcoming" \| "completed"`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<{
      id: string;
      title: string;
      slug: string;
      description: null | string;
      challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
      status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
      examinationType: null | { id: string; slug: string; name: string; };
      subject: null | { id: string; slug: string; name: string; };
      startsAt: string (ISO 8601);
      endsAt: string (ISO 8601);
      durationMinutes: null | number;
      rewardPoints: number;
      instructions: null | string;
      participationRules: ChallengeParticipationRules;
      rewards: ChallengeRewardRules;
      questionCount: number;
      participantCount: number;
      cbtExamId: null | string;
      participant: null | object;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/students/me/gamification/challenges/:id

View challenge instructions, participation state and progress.

Source: `src/modules/gamification/student-gamification.controller.ts` · `challengeDetail`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  progress: {
    joined: boolean | boolean;
    participantStatus: "ACTIVE" | "COMPLETED" | "REGISTERED" | "DISQUALIFIED";
    latestAttempt: null | {
      id: string;
      status: "IN_PROGRESS" | "SUBMITTED" | "GRADED" | "EXPIRED" | "ABANDONED";
      startedAt: string (ISO 8601);
      submittedAt: null | string (ISO 8601);
      expiresAt: null | string (ISO 8601);
      result: null | object;
    };
  };
  id: string;
  title: string;
  slug: string;
  description: null | string;
  challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  examinationType: null | { id: string; slug: string; name: string; };
  subject: null | { id: string; slug: string; name: string; };
  startsAt: string (ISO 8601);
  endsAt: string (ISO 8601);
  durationMinutes: null | number;
  rewardPoints: number;
  instructions: null | string;
  participationRules: {
    minPoints?: number;
    maxParticipants?: number;
    allowLateJoin?: boolean | boolean;
    eligibleExaminationTypeIds?: Array<string>;
  };
  rewards: {
    badgeSlug?: string;
  };
  questionCount: number;
  participantCount: number;
  cbtExamId: null | string;
  participant: null | {
    status: "ACTIVE" | "COMPLETED" | "REGISTERED" | "DISQUALIFIED";
    score: null | number;
    rank: null | number;
    joinedAt: string (ISO 8601);
    completedAt: null | string (ISO 8601);
    correctCount: number;
    totalAnswered: number;
    timeSpentSeconds: number;
  };
}
```

#### POST /api/v1/students/me/gamification/challenges/:id/complete

Complete a challenge from a submitted server-scored CBT attempt.

Source: `src/modules/gamification/student-gamification.controller.ts` · `completeChallenge`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `attemptId` (required) — `string`

Example body

```json
{
  "attemptId": "00000000-0000-4000-8000-000000000001"
}
```

**Response type**

```ts
{
  completion: {
    processed: boolean | boolean;
    alreadyProcessed: boolean | boolean;
    awardedPoints: number;
    badgesAwarded: Array<AwardedBadgeSummary>;
    challengeCompleted: boolean | boolean;
    challengeId: null | string;
    participantRank: null | number;
    streak: {
      currentStreakDays: number;
      longestStreakDays: number;
      lastActivityAt: null | string (ISO 8601);
      isNewDay: boolean | boolean;
      reset: boolean | boolean;
    };
  };
  challengeId: string;
  completed: boolean | boolean;
  challenge: {
    id: string;
    title: string;
    slug: string;
    status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  };
  participant: null | {
    status: "ACTIVE" | "COMPLETED" | "REGISTERED" | "DISQUALIFIED";
    score: null | number;
    rank: null | number;
    joinedAt: string (ISO 8601);
    completedAt: null | string (ISO 8601);
    correctCount: number;
    totalAnswered: number;
    timeSpentSeconds: number;
  };
  result: null | {
    attemptId: string;
    status: "IN_PROGRESS" | "SUBMITTED" | "GRADED" | "EXPIRED" | "ABANDONED";
    submittedAt: null | string (ISO 8601);
    timeSpentSeconds: number;
    totalQuestions: number;
    score: number;
    maxScore: number;
    percentage: number;
    correctCount: number;
    wrongCount: number;
    unansweredCount: number;
    passed: null | boolean | boolean;
  };
  rewards: {
    points: number;
    transaction: null | object;
    badges: Array<object>;
  };
}
```

#### POST /api/v1/students/me/gamification/challenges/:id/join

Join an eligible challenge.

Source: `src/modules/gamification/student-gamification.controller.ts` · `joinChallenge`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  progress: {
    joined: boolean | boolean;
    participantStatus: "ACTIVE" | "COMPLETED" | "REGISTERED" | "DISQUALIFIED";
    latestAttempt: null | {
      id: string;
      status: "IN_PROGRESS" | "SUBMITTED" | "GRADED" | "EXPIRED" | "ABANDONED";
      startedAt: string (ISO 8601);
      submittedAt: null | string (ISO 8601);
      expiresAt: null | string (ISO 8601);
      result: null | object;
    };
  };
  id: string;
  title: string;
  slug: string;
  description: null | string;
  challengeType: "WEEKLY" | "DAILY" | "TOPIC" | "EXAM" | "CUSTOM";
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  examinationType: null | { id: string; slug: string; name: string; };
  subject: null | { id: string; slug: string; name: string; };
  startsAt: string (ISO 8601);
  endsAt: string (ISO 8601);
  durationMinutes: null | number;
  rewardPoints: number;
  instructions: null | string;
  participationRules: {
    minPoints?: number;
    maxParticipants?: number;
    allowLateJoin?: boolean | boolean;
    eligibleExaminationTypeIds?: Array<string>;
  };
  rewards: {
    badgeSlug?: string;
  };
  questionCount: number;
  participantCount: number;
  cbtExamId: null | string;
  participant: null | {
    status: "ACTIVE" | "COMPLETED" | "REGISTERED" | "DISQUALIFIED";
    score: null | number;
    rank: null | number;
    joinedAt: string (ISO 8601);
    completedAt: null | string (ISO 8601);
    correctCount: number;
    totalAnswered: number;
    timeSpentSeconds: number;
  };
}
```

#### GET /api/v1/students/me/gamification/challenges/:id/result

View the authenticated student challenge result and rewards.

Source: `src/modules/gamification/student-gamification.controller.ts` · `challengeResult`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  challengeId: string;
  completed: boolean | boolean;
  challenge: {
    id: string;
    title: string;
    slug: string;
    status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  };
  participant: null | {
    status: "ACTIVE" | "COMPLETED" | "REGISTERED" | "DISQUALIFIED";
    score: null | number;
    rank: null | number;
    joinedAt: string (ISO 8601);
    completedAt: null | string (ISO 8601);
    correctCount: number;
    totalAnswered: number;
    timeSpentSeconds: number;
  };
  result: null | {
    attemptId: string;
    status: "IN_PROGRESS" | "SUBMITTED" | "GRADED" | "EXPIRED" | "ABANDONED";
    submittedAt: null | string (ISO 8601);
    timeSpentSeconds: number;
    totalQuestions: number;
    score: number;
    maxScore: number;
    percentage: number;
    correctCount: number;
    wrongCount: number;
    unansweredCount: number;
    passed: null | boolean | boolean;
  };
  rewards: {
    points: number;
    transaction: null | object;
    badges: Array<object>;
  };
}
```

#### POST /api/v1/students/me/gamification/challenges/:id/start

Start the challenge CBT attempt using the existing CBT engine.

Source: `src/modules/gamification/student-gamification.controller.ts` · `startChallenge`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  challengeId: string;
  cbtExamId: string;
  participantStatus: "ACTIVE";
  attempt: {
    id: string;
    cbtExamId: null | string;
    mode: "PRACTICE" | "CBT" | "PAST_PAPER";
    status: "IN_PROGRESS" | "SUBMITTED" | "GRADED" | "EXPIRED" | "ABANDONED";
    title: null | string;
    startedAt: string (ISO 8601);
    expiresAt: null | string (ISO 8601);
    submittedAt: null | string (ISO 8601);
    remainingSeconds: null | number;
    questions: Array<object>;
    result: null | {
      id: string;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      submittedAt: null | string (ISO 8601);
      timeSpentSeconds: number;
      attemptId: string;
      totalQuestions: number;
      score: string | number (decimal);
      maxScore: string | number (decimal);
      percentage: string | number (decimal);
      grade: null | string;
      correctCount: number;
      wrongCount: number;
      unansweredCount: number;
      passed: null | boolean | boolean;
      statistics: null | string | number | false | true | JsonObject | JsonArray;
      configurationSnapshot: null | string | number | false | true | JsonObject | JsonArray;
      computedAt: string (ISO 8601);
    };
  };
}
```

#### GET /api/v1/students/me/gamification/points

Get ledger-derived points balance and immutable point history.

Source: `src/modules/gamification/student-gamification.controller.ts` · `points`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `reason` (optional) — `PointReason \| undefined`

**Response type**

```ts
{
  balance: number;
  totalEarned: number;
  totalDeducted: number;
  history: Array<object>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

#### GET /api/v1/students/me/gamification/privacy

Read the student leaderboard privacy preference.

Source: `src/modules/gamification/student-gamification.controller.ts` · `privacy`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  leaderboardOptOut: boolean | boolean;
  hiddenFromLeaderboards: boolean | boolean;
}
```

#### PATCH /api/v1/students/me/gamification/privacy

Opt out of or back into public leaderboards.

Source: `src/modules/gamification/student-gamification.controller.ts` · `updatePrivacy`

Authentication: required by the route declarations.

Success status: `200`.

**Request body**

- `leaderboardOptOut` (required) — `boolean`

Example body

```json
{
  "leaderboardOptOut": true
}
```

**Response type**

```ts
{
  leaderboardOptOut: boolean | boolean;
  hiddenFromLeaderboards: boolean | boolean;
}
```

#### GET /api/v1/students/me/gamification/rankings

Get the student personal leaderboard rankings and privacy state.

Source: `src/modules/gamification/student-gamification.controller.ts` · `rankings`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  leaderboards: Record<string, unknown>;
  challenges: Array<{
      challengeId: string;
      title: string;
      slug: string;
      status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
      rank: null | number;
      score: number;
      hidden: boolean | boolean;
      completedAt: null | string (ISO 8601);
    }>;
}
```

#### GET /api/v1/students/me/gamification/streaks

Get current and longest UTC study streaks.

Source: `src/modules/gamification/student-gamification.controller.ts` · `streaks`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  currentStreakDays: number;
  longestStreakDays: number;
  lastActivityAt: null | string (ISO 8601);
  timezone: string;
  qualifyingActivities: Array<"EXAM_COMPLETED" | "CHALLENGE_COMPLETED">;
  todayActive: boolean | boolean;
  today: string;
}
```

### subjects

#### GET /api/v1/subjects

List active subjects with optional examination type filter.

Source: `src/modules/subjects/subjects.controller.ts` · `listPublic`

Success status: `200`.

**Query parameters**

- `examinationTypeId` (optional) — `string \| undefined`

**Response type**

```ts
Array<{
    examinationTypes: Array<object>;
  }>
```

#### POST /api/v1/subjects

Create a subject and optionally link examination types.

Source: `src/modules/subjects/subjects.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `name` (required) — `string`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `sortOrder` (optional) — `number \| undefined`
- `examinationTypeIds` (optional) — `string[] \| undefined`

Example body

```json
{
  "name": "example"
}
```

**Response type**

```ts
{
  examinationTypes: Array<object>;
}
```

#### DELETE /api/v1/subjects/:id

Deactivate a subject.

Source: `src/modules/subjects/subjects.controller.ts` · `remove`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### GET /api/v1/subjects/:id

Get an active subject by id.

Source: `src/modules/subjects/subjects.controller.ts` · `getPublic`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  examinationTypes: Array<object>;
}
```

#### PATCH /api/v1/subjects/:id

Update a subject and optionally synchronise its examination types.

Source: `src/modules/subjects/subjects.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `name` (optional) — `string \| undefined`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `sortOrder` (optional) — `number \| undefined`
- `examinationTypeIds` (optional) — `string[] \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  examinationTypes: Array<object>;
}
```

#### GET /api/v1/subjects/:id/examination-types

List active examination types associated with a subject.

Source: `src/modules/subjects/subjects.controller.ts` · `listExaminationTypes`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
Array<object>
```

#### POST /api/v1/subjects/:id/examination-types

Associate a subject with an examination type.

Source: `src/modules/subjects/subjects.controller.ts` · `linkExaminationType`

Authentication: required by the route declarations.

Success status: `201`.

**Path parameters** — `id`

`id: string`

**Request body**

- `examinationTypeId` (required) — `string`

Example body

```json
{
  "examinationTypeId": "00000000-0000-4000-8000-000000000001"
}
```

**Response type**

```ts
{
  examinationTypes: Array<object>;
}
```

#### DELETE /api/v1/subjects/:id/examination-types/:examinationTypeId

Remove the association between a subject and an examination type.

Source: `src/modules/subjects/subjects.controller.ts` · `unlinkExaminationType`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Path parameters** — `examinationTypeId`

`examinationTypeId: string`

**Response type**

```ts
void
```

#### GET /api/v1/subjects/:id/topics

List active topics for a subject.

Source: `src/modules/subjects/subjects.controller.ts` · `listTopics`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
Array<object>
```

#### GET /api/v1/subjects/admin

List all subjects including inactive ones.

Source: `src/modules/subjects/subjects.controller.ts` · `listAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `examinationTypeId` (optional) — `string \| undefined`

**Response type**

```ts
Array<{
    examinationTypes: Array<object>;
  }>
```

#### GET /api/v1/subjects/admin/:id

Get any subject by id.

Source: `src/modules/subjects/subjects.controller.ts` · `getAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  examinationTypes: Array<object>;
}
```

### subscriptions

#### POST /api/v1/subscriptions

Subscribe to a plan or change plan: creates a server-side payment and returns the provider checkout URL (free plans activate immediately).

Source: `src/modules/payments/subscriptions.controller.ts` · `subscribe`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `planId` (required) — `string`
- `provider` (optional) — `"PAYSTACK" \| "FLUTTERWAVE" \| undefined`

Example body

```json
{
  "planId": "00000000-0000-4000-8000-000000000001"
}
```

**Response type**

```ts
{
  subscription?: unknown;
  reference: string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  providerReference: null | string;
  authorizationUrl: null | string;
  accessCode: null | string;
  payment: {
    id: string;
    reference: string;
    userId: string;
    planId: null | string;
    subscriptionId: null | string;
    lessonBookingId: null | string;
    provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
    providerReference: null | string;
    purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
    amount: number;
    amountMinor: number;
    currency: string;
    status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
    verifiedAt: null | string (ISO 8601);
    verifiedAmount: null | number;
    verifiedCurrency: null | string;
    initiatedAt: string (ISO 8601);
    paidAt: null | string (ISO 8601);
    failedAt: null | string (ISO 8601);
    failureReason: null | string;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    plan: null | {
      id: string;
      slug: string;
      description: null | string;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      deletedAt: null | string (ISO 8601);
      name: string;
      price: string | number (decimal);
      currency: string;
      isActive: boolean | boolean;
      sortOrder: number;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
      intervalCount: number;
      trialDays: number;
      isPublic: boolean | boolean;
    };
    subscription: null | object;
    lessonBooking: null | {
      id: string;
      status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      lessonId: string;
      studentId: string;
      scheduledStartAt: string (ISO 8601);
      scheduledEndAt: string (ISO 8601);
      rescheduledFromAt: null | string (ISO 8601);
      paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      idempotencyKey: null | string;
      paymentExpiresAt: null | string (ISO 8601);
      priceSnapshot: string | number (decimal);
      studentNotes: null | string;
      cancellationReason: null | string;
      meetingUrl: null | string;
      meetingPasscode: null | string;
      cancelledAt: null | string (ISO 8601);
      completedAt: null | string (ISO 8601);
    };
    refunds: Array<object | object>;
    receiptAvailable: boolean | boolean;
  } | {
    user: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
    webhookEvents: Array<object>;
    teacherEarning: null | {
      grossAmount: number;
      platformCommissionAmount: number;
      netAmount: number;
      commissionRate: number;
      id: string;
      status: "PENDING" | "CANCELLED" | "AVAILABLE" | "PAID" | "HELD";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      teacherProfileId: string;
      currency: string;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      lessonBookingId: null | string;
      paidAt: null | string (ISO 8601);
      paymentId: string;
      payoutReference: null | string;
      availableAt: null | string (ISO 8601);
    };
    id: string;
    reference: string;
    userId: string;
    planId: null | string;
    subscriptionId: null | string;
    lessonBookingId: null | string;
    provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
    providerReference: null | string;
    purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
    amount: number;
    amountMinor: number;
    currency: string;
    status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
    verifiedAt: null | string (ISO 8601);
    verifiedAmount: null | number;
    verifiedCurrency: null | string;
    initiatedAt: string (ISO 8601);
    paidAt: null | string (ISO 8601);
    failedAt: null | string (ISO 8601);
    failureReason: null | string;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    plan: null | {
      id: string;
      slug: string;
      description: null | string;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      deletedAt: null | string (ISO 8601);
      name: string;
      price: string | number (decimal);
      currency: string;
      isActive: boolean | boolean;
      sortOrder: number;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
      intervalCount: number;
      trialDays: number;
      isPublic: boolean | boolean;
    };
    subscription: null | object;
    lessonBooking: null | {
      id: string;
      status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      lessonId: string;
      studentId: string;
      scheduledStartAt: string (ISO 8601);
      scheduledEndAt: string (ISO 8601);
      rescheduledFromAt: null | string (ISO 8601);
      paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      idempotencyKey: null | string;
      paymentExpiresAt: null | string (ISO 8601);
      priceSnapshot: string | number (decimal);
      studentNotes: null | string;
      cancellationReason: null | string;
      meetingUrl: null | string;
      meetingPasscode: null | string;
      cancelledAt: null | string (ISO 8601);
      completedAt: null | string (ISO 8601);
    };
    refunds: Array<object | object>;
    receiptAvailable: boolean | boolean;
  };
}
```

#### GET /api/v1/subscriptions/:id

Get one owned subscription with its payment history.

Source: `src/modules/payments/subscriptions.controller.ts` · `getOwn`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  payments?: Array<{
      amount: number;
    }>;
  paymentCount?: number;
  user?: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
  priceSnapshot: number;
  priceSnapshotMinor: number;
  isCurrent: boolean | boolean;
  plan: {
    id: string;
    name: string;
    slug: string;
    description: null | string;
    price: number;
    currency: string;
    billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
    intervalCount: number;
    isActive: boolean | boolean;
    features: Array<object>;
  };
  id: string;
  status: "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  userId: string;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  cancellationReason: null | string;
  cancelledAt: null | string (ISO 8601);
  planId: string;
  startedAt: string (ISO 8601);
  currentPeriodStart: string (ISO 8601);
  currentPeriodEnd: string (ISO 8601);
  trialEndsAt: null | string (ISO 8601);
  endedAt: null | string (ISO 8601);
  cancelAtPeriodEnd: boolean | boolean;
  autoRenew: boolean | boolean;
  renewalCount: number;
  renewalAttempts: number;
  lastRenewedAt: null | string (ISO 8601);
  nextBillingAt: null | string (ISO 8601);
  gracePeriodEndsAt: null | string (ISO 8601);
  providerCustomerCode: null | string;
  providerSubscriptionCode: null | string;
}
```

#### POST /api/v1/subscriptions/:id/cancel

Cancel an owned subscription immediately or schedule cancellation at period end.

Source: `src/modules/payments/subscriptions.controller.ts` · `cancelOwn`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `reason` (optional) — `string \| undefined`
- `cancelAtPeriodEnd` (optional) — `boolean \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  payments?: Array<{
      amount: number;
    }>;
  paymentCount?: number;
  user?: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
  priceSnapshot: number;
  priceSnapshotMinor: number;
  isCurrent: boolean | boolean;
  plan: {
    id: string;
    name: string;
    slug: string;
    description: null | string;
    price: number;
    currency: string;
    billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
    intervalCount: number;
    isActive: boolean | boolean;
    features: Array<object>;
  };
  id: string;
  status: "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
  createdAt: string (ISO 8601);
  updatedAt: string (ISO 8601);
  currency: string;
  userId: string;
  metadata: null | string | number | false | true | JsonObject | JsonArray;
  cancellationReason: null | string;
  cancelledAt: null | string (ISO 8601);
  planId: string;
  startedAt: string (ISO 8601);
  currentPeriodStart: string (ISO 8601);
  currentPeriodEnd: string (ISO 8601);
  trialEndsAt: null | string (ISO 8601);
  endedAt: null | string (ISO 8601);
  cancelAtPeriodEnd: boolean | boolean;
  autoRenew: boolean | boolean;
  renewalCount: number;
  renewalAttempts: number;
  lastRenewedAt: null | string (ISO 8601);
  nextBillingAt: null | string (ISO 8601);
  gracePeriodEndsAt: null | string (ISO 8601);
  providerCustomerCode: null | string;
  providerSubscriptionCode: null | string;
}
```

#### POST /api/v1/subscriptions/:id/change

Upgrade or downgrade to another plan; the new plan activates after payment verification and replaces the old subscription.

Source: `src/modules/payments/subscriptions.controller.ts` · `changePlan`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `planId` (required) — `string`
- `provider` (optional) — `"PAYSTACK" \| "FLUTTERWAVE" \| undefined`

Example body

```json
{
  "planId": "00000000-0000-4000-8000-000000000001"
}
```

**Response type**

```ts
{
  replacedSubscriptionId: string;
  subscription?: unknown;
  reference: string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  providerReference: null | string;
  authorizationUrl: null | string;
  accessCode: null | string;
  payment: {
    id: string;
    reference: string;
    userId: string;
    planId: null | string;
    subscriptionId: null | string;
    lessonBookingId: null | string;
    provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
    providerReference: null | string;
    purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
    amount: number;
    amountMinor: number;
    currency: string;
    status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
    verifiedAt: null | string (ISO 8601);
    verifiedAmount: null | number;
    verifiedCurrency: null | string;
    initiatedAt: string (ISO 8601);
    paidAt: null | string (ISO 8601);
    failedAt: null | string (ISO 8601);
    failureReason: null | string;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    plan: null | {
      id: string;
      slug: string;
      description: null | string;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      deletedAt: null | string (ISO 8601);
      name: string;
      price: string | number (decimal);
      currency: string;
      isActive: boolean | boolean;
      sortOrder: number;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
      intervalCount: number;
      trialDays: number;
      isPublic: boolean | boolean;
    };
    subscription: null | object;
    lessonBooking: null | {
      id: string;
      status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      lessonId: string;
      studentId: string;
      scheduledStartAt: string (ISO 8601);
      scheduledEndAt: string (ISO 8601);
      rescheduledFromAt: null | string (ISO 8601);
      paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      idempotencyKey: null | string;
      paymentExpiresAt: null | string (ISO 8601);
      priceSnapshot: string | number (decimal);
      studentNotes: null | string;
      cancellationReason: null | string;
      meetingUrl: null | string;
      meetingPasscode: null | string;
      cancelledAt: null | string (ISO 8601);
      completedAt: null | string (ISO 8601);
    };
    refunds: Array<object | object>;
    receiptAvailable: boolean | boolean;
  } | {
    user: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
    webhookEvents: Array<object>;
    teacherEarning: null | {
      grossAmount: number;
      platformCommissionAmount: number;
      netAmount: number;
      commissionRate: number;
      id: string;
      status: "PENDING" | "CANCELLED" | "AVAILABLE" | "PAID" | "HELD";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      teacherProfileId: string;
      currency: string;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      lessonBookingId: null | string;
      paidAt: null | string (ISO 8601);
      paymentId: string;
      payoutReference: null | string;
      availableAt: null | string (ISO 8601);
    };
    id: string;
    reference: string;
    userId: string;
    planId: null | string;
    subscriptionId: null | string;
    lessonBookingId: null | string;
    provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
    providerReference: null | string;
    purpose: "SUBSCRIPTION" | "LESSON_BOOKING" | "OTHER";
    amount: number;
    amountMinor: number;
    currency: string;
    status: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
    verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "FAILED" | "MISMATCH";
    verifiedAt: null | string (ISO 8601);
    verifiedAmount: null | number;
    verifiedCurrency: null | string;
    initiatedAt: string (ISO 8601);
    paidAt: null | string (ISO 8601);
    failedAt: null | string (ISO 8601);
    failureReason: null | string;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    plan: null | {
      id: string;
      slug: string;
      description: null | string;
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      deletedAt: null | string (ISO 8601);
      name: string;
      price: string | number (decimal);
      currency: string;
      isActive: boolean | boolean;
      sortOrder: number;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
      intervalCount: number;
      trialDays: number;
      isPublic: boolean | boolean;
    };
    subscription: null | object;
    lessonBooking: null | {
      id: string;
      status: "PENDING" | "REJECTED" | "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "NO_SHOW" | "RESCHEDULED";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      lessonId: string;
      studentId: string;
      scheduledStartAt: string (ISO 8601);
      scheduledEndAt: string (ISO 8601);
      rescheduledFromAt: null | string (ISO 8601);
      paymentStatus: "PENDING" | "CANCELLED" | "REFUNDED" | "NOT_REQUIRED" | "PROCESSING" | "SUCCESSFUL" | "FAILED" | "PARTIALLY_REFUNDED";
      idempotencyKey: null | string;
      paymentExpiresAt: null | string (ISO 8601);
      priceSnapshot: string | number (decimal);
      studentNotes: null | string;
      cancellationReason: null | string;
      meetingUrl: null | string;
      meetingPasscode: null | string;
      cancelledAt: null | string (ISO 8601);
      completedAt: null | string (ISO 8601);
    };
    refunds: Array<object | object>;
    receiptAvailable: boolean | boolean;
  };
}
```

#### GET /api/v1/subscriptions/current

Get the current subscription, renewal date and active entitlements.

Source: `src/modules/payments/subscriptions.controller.ts` · `current`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  current: null | {
    payments?: Array<object>;
    paymentCount?: number;
    user?: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
    priceSnapshot: number;
    priceSnapshotMinor: number;
    isCurrent: boolean | boolean;
    plan: {
      id: string;
      name: string;
      slug: string;
      description: null | string;
      price: number;
      currency: string;
      billingInterval: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY" | "ANNUAL" | "ONE_TIME";
      intervalCount: number;
      isActive: boolean | boolean;
      features: Array<object>;
    };
    id: string;
    status: "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
    createdAt: string (ISO 8601);
    updatedAt: string (ISO 8601);
    currency: string;
    userId: string;
    metadata: null | string | number | false | true | JsonObject | JsonArray;
    cancellationReason: null | string;
    cancelledAt: null | string (ISO 8601);
    planId: string;
    startedAt: string (ISO 8601);
    currentPeriodStart: string (ISO 8601);
    currentPeriodEnd: string (ISO 8601);
    trialEndsAt: null | string (ISO 8601);
    endedAt: null | string (ISO 8601);
    cancelAtPeriodEnd: boolean | boolean;
    autoRenew: boolean | boolean;
    renewalCount: number;
    renewalAttempts: number;
    lastRenewedAt: null | string (ISO 8601);
    nextBillingAt: null | string (ISO 8601);
    gracePeriodEndsAt: null | string (ISO 8601);
    providerCustomerCode: null | string;
    providerSubscriptionCode: null | string;
  };
  entitlements: {
    userId: string;
    subscriptionId: null | string;
    plan: null | {
      id: string;
      name: string;
      slug: string;
      billingInterval: string;
    };
    status: null | "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
    active: boolean | boolean;
    currentPeriodStart: null | string (ISO 8601);
    currentPeriodEnd: null | string (ISO 8601);
    cancelAtPeriodEnd: boolean | boolean;
    autoRenew: boolean | boolean;
    gracePeriodEndsAt: null | string (ISO 8601);
    daysRemaining: null | number;
    features: Record<string, EntitlementFeature>;
    limits: Record<string, number | null>;
    benefits: Array<object>;
    premium: boolean | boolean;
  };
  renewalDate: null | string (ISO 8601);
  expiresAt: null | string (ISO 8601);
}
```

#### GET /api/v1/subscriptions/entitlements

Get the effective server-side entitlements and limits for the student.

Source: `src/modules/payments/subscriptions.controller.ts` · `entitlementsForUser`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  userId: string;
  subscriptionId: null | string;
  plan: null | {
    id: string;
    name: string;
    slug: string;
    billingInterval: string;
  };
  status: null | "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
  active: boolean | boolean;
  currentPeriodStart: null | string (ISO 8601);
  currentPeriodEnd: null | string (ISO 8601);
  cancelAtPeriodEnd: boolean | boolean;
  autoRenew: boolean | boolean;
  gracePeriodEndsAt: null | string (ISO 8601);
  daysRemaining: null | number;
  features: Record<string, EntitlementFeature>;
  limits: Record<string, number | null>;
  benefits: Array<{
      featureKey: string;
      isEnabled: boolean | boolean;
      limitValue: null | number;
      isUnlimited: boolean | boolean;
    }>;
  premium: boolean | boolean;
}
```

#### GET /api/v1/subscriptions/history

List the authenticated student subscription history.

Source: `src/modules/payments/subscriptions.controller.ts` · `history`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (optional) — `number \| undefined`
- `limit` (optional) — `number \| undefined`
- `status` (optional) — `SubscriptionStatus \| undefined`
- `planId` (optional) — `string \| undefined`
- `userId` (optional) — `string \| undefined`
- `search` (optional) — `string \| undefined`

**Response type**

```ts
{
  data: Array<{
      payments?: Array<object>;
      paymentCount?: number;
      user?: { id: string; role: UserRole; email: string; firstName: string; lastName: string; };
      priceSnapshot: number;
      priceSnapshotMinor: number;
      isCurrent: boolean | boolean;
      plan: object;
      id: string;
      status: "ACTIVE" | "PENDING" | "SUSPENDED" | "CANCELLED" | "FAILED" | "EXPIRED" | "PAST_DUE";
      createdAt: string (ISO 8601);
      updatedAt: string (ISO 8601);
      currency: string;
      userId: string;
      metadata: null | string | number | false | true | JsonObject | JsonArray;
      cancellationReason: null | string;
      cancelledAt: null | string (ISO 8601);
      planId: string;
      startedAt: string (ISO 8601);
      currentPeriodStart: string (ISO 8601);
      currentPeriodEnd: string (ISO 8601);
      trialEndsAt: null | string (ISO 8601);
      endedAt: null | string (ISO 8601);
      cancelAtPeriodEnd: boolean | boolean;
      autoRenew: boolean | boolean;
      renewalCount: number;
      renewalAttempts: number;
      lastRenewedAt: null | string (ISO 8601);
      nextBillingAt: null | string (ISO 8601);
      gracePeriodEndsAt: null | string (ISO 8601);
      providerCustomerCode: null | string;
      providerSubscriptionCode: null | string;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean | boolean;
    hasPreviousPage: boolean | boolean;
  };
}
```

### subtopics

#### GET /api/v1/subtopics

List active subtopics, optionally filtered by topic.

Source: `src/modules/subtopics/subtopics.controller.ts` · `listPublic`

Success status: `200`.

**Query parameters**

- `topicId` (optional) — `string \| undefined`

**Response type**

```ts
Array<object>
```

#### POST /api/v1/subtopics

Create a subtopic under a topic.

Source: `src/modules/subtopics/subtopics.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `topicId` (required) — `string`
- `name` (required) — `string`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `sortOrder` (optional) — `number \| undefined`
- `isActive` (optional) — `boolean \| undefined`

Example body

```json
{
  "topicId": "00000000-0000-4000-8000-000000000001",
  "name": "example"
}
```

**Response type**

```ts
object
```

#### DELETE /api/v1/subtopics/:id

Deactivate a subtopic.

Source: `src/modules/subtopics/subtopics.controller.ts` · `remove`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### GET /api/v1/subtopics/:id

Get an active subtopic by id.

Source: `src/modules/subtopics/subtopics.controller.ts` · `getPublic`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### PATCH /api/v1/subtopics/:id

Update a subtopic.

Source: `src/modules/subtopics/subtopics.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `name` (optional) — `string \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `sortOrder` (optional) — `number \| undefined`

Example body

```json
{}
```

**Response type**

```ts
object
```

#### GET /api/v1/subtopics/admin

List all subtopics including inactive ones.

Source: `src/modules/subtopics/subtopics.controller.ts` · `listAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `topicId` (optional) — `string \| undefined`

**Response type**

```ts
Array<object>
```

#### GET /api/v1/subtopics/admin/:id

Get any subtopic by id.

Source: `src/modules/subtopics/subtopics.controller.ts` · `getAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

### topics

#### GET /api/v1/topics

List active topics, optionally filtered by subject.

Source: `src/modules/topics/topics.controller.ts` · `listPublic`

Success status: `200`.

**Query parameters**

- `subjectId` (optional) — `string \| undefined`

**Response type**

```ts
Array<object>
```

#### POST /api/v1/topics

Create a topic under a subject.

Source: `src/modules/topics/topics.controller.ts` · `create`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `subjectId` (required) — `string`
- `name` (required) — `string`
- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `sortOrder` (optional) — `number \| undefined`
- `isActive` (optional) — `boolean \| undefined`

Example body

```json
{
  "subjectId": "00000000-0000-4000-8000-000000000001",
  "name": "example"
}
```

**Response type**

```ts
object
```

#### DELETE /api/v1/topics/:id

Deactivate a topic.

Source: `src/modules/topics/topics.controller.ts` · `remove`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

#### GET /api/v1/topics/:id

Get an active topic by id.

Source: `src/modules/topics/topics.controller.ts` · `getPublic`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

#### PATCH /api/v1/topics/:id

Update a topic.

Source: `src/modules/topics/topics.controller.ts` · `update`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `slug` (optional) — `string \| undefined`
- `description` (optional) — `string \| undefined`
- `name` (optional) — `string \| undefined`
- `isActive` (optional) — `boolean \| undefined`
- `sortOrder` (optional) — `number \| undefined`

Example body

```json
{}
```

**Response type**

```ts
object
```

#### GET /api/v1/topics/:id/subtopics

List active subtopics for a topic.

Source: `src/modules/topics/topics.controller.ts` · `listSubtopics`

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
Array<object>
```

#### GET /api/v1/topics/admin

List all topics including inactive ones.

Source: `src/modules/topics/topics.controller.ts` · `listAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `subjectId` (optional) — `string \| undefined`

**Response type**

```ts
Array<object>
```

#### GET /api/v1/topics/admin/:id

Get any topic by id.

Source: `src/modules/topics/topics.controller.ts` · `getAdmin`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
object
```

### users

#### GET /api/v1/users

List users (requires users:read).

Source: `src/modules/users/users.controller.ts` · `listUsers`

Authentication: required by the route declarations.

Success status: `200`.

**Query parameters**

- `page` (required) — `number`
- `limit` (required) — `number`
- `search` (optional) — `string \| undefined`
- `role` (optional) — `UserRole \| undefined`
- `status` (optional) — `UserStatus \| undefined`

**Response type**

```ts
{
  items: Array<{
      permissions: Array<string>;
    }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
```

#### GET /api/v1/users/:id

Get a user by id (requires users:read).

Source: `src/modules/users/users.controller.ts` · `getUser`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
{
  deletedAt: null | string (ISO 8601);
  permissions: Array<string>;
}
```

#### PATCH /api/v1/users/:id

Update a user profile (requires users:update).

Source: `src/modules/users/users.controller.ts` · `updateUser`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `firstName` (optional) — `string \| undefined`
- `lastName` (optional) — `string \| undefined`
- `phone` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  deletedAt: null | string (ISO 8601);
  permissions: Array<string>;
}
```

#### PATCH /api/v1/users/:id/roles

Assign base and staff roles to another user (requires users:assign_roles).

Source: `src/modules/users/users.controller.ts` · `updateUserRoles`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `role` (optional) — `UserRole \| undefined`
- `staffRoleSlugs` (optional) — `string[] \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  deletedAt: null | string (ISO 8601);
  permissions: Array<string>;
}
```

#### PATCH /api/v1/users/:id/status

Activate, suspend or disable a user (requires users:update_status).

Source: `src/modules/users/users.controller.ts` · `updateUserStatus`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `status` (required) — `"ACTIVE" \| "SUSPENDED" \| "DISABLED"`

Example body

```json
{
  "status": "ACTIVE"
}
```

**Response type**

```ts
{
  deletedAt: null | string (ISO 8601);
  permissions: Array<string>;
}
```

#### PATCH /api/v1/users/:id/teacher-verification

Approve or reject teacher verification (requires teachers:review).

Source: `src/modules/users/users.controller.ts` · `reviewTeacher`

Authentication: required by the route declarations.

Success status: `200`.

**Path parameters** — `id`

`id: string`

**Request body**

- `status` (required) — `"VERIFIED" \| "REJECTED"`
- `rejectionReason` (optional) — `string \| undefined`

Example body

```json
{
  "status": "VERIFIED"
}
```

**Response type**

```ts
object
```

#### POST /api/v1/users/admins

Create an administrative account (protected administrative flow).

Source: `src/modules/users/users.controller.ts` · `createAdmin`

Authentication: required by the route declarations.

Success status: `201`.

**Request body**

- `email` (required) — `string`
- `password` (required) — `string`
- `firstName` (required) — `string`
- `lastName` (required) — `string`
- `staffRoleSlugs` (optional) — `string[] \| undefined`

Example body

```json
{
  "email": "student@example.com",
  "password": "ExamplePassword123!",
  "firstName": "example",
  "lastName": "example"
}
```

**Response type**

```ts
{
  deletedAt: null | string (ISO 8601);
  permissions: Array<string>;
}
```

#### DELETE /api/v1/users/me

Delete the current user account and revoke all sessions.

Source: `src/modules/users/users.controller.ts` · `deleteMe`

Authentication: required by the route declarations.

Success status: `204`.

**Response type**

```ts
void
```

#### GET /api/v1/users/me

Get the current user profile.

Source: `src/modules/users/users.controller.ts` · `getMe`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
{
  permissions: Array<string>;
}
```

#### PATCH /api/v1/users/me

Update the current user profile.

Source: `src/modules/users/users.controller.ts` · `updateMe`

Authentication: required by the route declarations.

Success status: `200`.

**Request body**

- `firstName` (optional) — `string \| undefined`
- `lastName` (optional) — `string \| undefined`
- `phone` (optional) — `string \| undefined`

Example body

```json
{}
```

**Response type**

```ts
{
  permissions: Array<string>;
}
```

#### GET /api/v1/users/me/sessions

List active sessions for the current user.

Source: `src/modules/users/users.controller.ts` · `getMySessions`

Authentication: required by the route declarations.

Success status: `200`.

**Response type**

```ts
Array<{
    id: string;
    current: boolean | boolean;
    userAgent: null | string;
    ipAddress: null | string;
    createdAt: string (ISO 8601);
    lastUsedAt: null | string (ISO 8601);
    expiresAt: string (ISO 8601);
  }>
```

#### DELETE /api/v1/users/me/sessions/:id

Revoke one of the current user sessions.

Source: `src/modules/users/users.controller.ts` · `revokeMySession`

Authentication: required by the route declarations.

Success status: `204`.

**Path parameters** — `id`

`id: string`

**Response type**

```ts
void
```

### webhooks

#### POST /api/v1/webhooks/flutterwave

Receive Flutterwave webhooks. The verif-hash header is verified on the server; duplicate events are idempotent and successful payment events are independently verified with Flutterwave before activation..

Source: `src/modules/payments/webhooks.controller.ts` · `handleFlutterwave`

Success status: `200`.

**Response type**

```ts
{
  received: boolean | boolean;
  duplicate: boolean | boolean;
  status: "PROCESSING" | "FAILED" | "RECEIVED" | "PROCESSED" | "IGNORED";
  eventId: string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  result?: unknown;
}
```

#### POST /api/v1/webhooks/paystack

Receive Paystack webhooks. The x-paystack-signature HMAC-SHA512 is verified against the raw request body; duplicate events are idempotent and successful payment events are independently verified with Paystack before activation..

Source: `src/modules/payments/webhooks.controller.ts` · `handlePaystack`

Success status: `200`.

**Response type**

```ts
{
  received: boolean | boolean;
  duplicate: boolean | boolean;
  status: "PROCESSING" | "FAILED" | "RECEIVED" | "PROCESSED" | "IGNORED";
  eventId: string;
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE" | "MANUAL";
  result?: unknown;
}
```

