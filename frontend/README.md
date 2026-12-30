# ExamPrepOnline web

Next.js App Router front end with public, student, teacher and administrator areas (93 routes), built against the ExamPrepOnline API (`/api/v1`).

## Read this first: what has and has not been verified
- **`next build` has not been run.** The build environment could not download packages, so Next.js was never installed. Run `npm install && npm run build` first and treat any error as unfinished work.
- **No full TypeScript check** (React type packages were unavailable). `strict` is off.
- **Never run against the real backend.** Tests use a stand-in router and a test-only fake API whose responses are generated from the types in the API reference.

## Install and configure
Requires Node 20 or later.

    npm install
    cp .env.example .env.local

| Variable | Purpose |
|---|---|
| `API_PROXY_TARGET` | Where the backend runs (default `http://localhost:3000`) |
| `NEXT_PUBLIC_API_URL` | Leave as `/api/v1` to use the proxy |
| `NEXT_PUBLIC_CSRF_HEADER` | **Confirm in Swagger**; not named in the API reference |
| `NEXT_PUBLIC_CONTACT_*` | Optional contact details |

## Run
    npm run dev          # http://localhost:3001
    npm run build && npm start

The proxy keeps the backend's HttpOnly auth cookies on the same origin. If you call the API directly instead, the backend needs CORS with credentials and suitable cookie settings. Check that the backend's email links and payment return URL point at this site (`/verify-email`, `/reset-password`, `/payment/return`).

## Test
    npx playwright install chromium    # first time only
    npm test

| Step | What it checks |
|---|---|
| `tests/unit.cjs` | CSV parsing, safe redirects and URLs, formatting |
| `npm run audit:api` | Every API call in the source exists in `docs/api-contract.txt` |
| `tests/e2e.cjs` | All routes at 390, 768 and 1440 px with data; at 390 px empty and failing |
| `tests/flows.cjs` | 12 journeys: route guards, sign-in, offline answer queue, submit, admin actions, import |

`npm run preview` serves the test build with fake data on port 3001 (set the cookie `fixture_role` to `STUDENT`, `TEACHER` or `ADMIN`). Never deploy `preview/`.

## Layout
    app/          routes: (public), (auth), student, teacher, admin
    components/   shared UI and layouts
    lib/          API client, auth, hooks, formatting
    docs/         API mapping, backend dependencies, condensed API reference
    public/       logo variants and Poppins fonts

## Security notes
- The server is the authority for sign-in, permissions, payments, entitlements, exam timing and scoring. Route guards here are for usability only.
- Auth tokens stay in HttpOnly cookies. The CSRF token is kept in `sessionStorage`.
- Unsaved exam answers are queued in `localStorage` until the server accepts them.
- There is no Content-Security-Policy yet; add one for your production domains.

## Brand
The supplied logo's black is recoloured deep navy (`#10275c`) as requested, with orange `#ee6a31`. The untouched original is `public/brand/logo-original.png`. Confirm you have the right to distribute the bundled Poppins fonts (published under the SIL Open Font License; include its text when shipping).

See also `docs/API_MAPPING.md` and `docs/BACKEND_DEPENDENCIES.md`.
