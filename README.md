# JobConnect

[![CI](https://github.com/sudhan-murugan/jobconnect-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/sudhan-murugan/jobconnect-frontend/actions/workflows/ci.yml)

A full-stack (MERN) job portal: recruiters post jobs and review applicants; job seekers search, apply with a PDF resume and track their applications. This repository is the **React frontend**; the API is in [jobconnect-backend](https://github.com/sudhan-murugan/jobconnect-backend).

| | |
| --- | --- |
| **Live demo** | https://jobconnect-cvu9.onrender.com |
| **API** | https://jobconnect-api-st5u.onrender.com ([Swagger docs](https://jobconnect-api-st5u.onrender.com/api/docs)) |

**Demo logins** (password `Demo1234`): `demo.recruiter@example.com` (recruiter) and `demo.seeker@example.com` (job seeker).
Free hosting: the first load after a quiet period can take up to a minute while the API wakes up (the footer shows "Waking up the API…").

## Screenshots

| Home | Job search |
| --- | --- |
| ![Home page with job search and latest jobs](docs/screenshots/home.png) | ![Job search with keyword and location filters](docs/screenshots/job-search.png) |
| **Apply with your profile resume** | **Job seeker dashboard** |
| ![Apply dialog with profile resume and cover note](docs/screenshots/apply.png) | ![Job seeker dashboard with application statuses](docs/screenshots/seeker-dashboard.png) |
| **Recruiter dashboard** | **Reviewing applicants** |
| ![Recruiter dashboard with applicant counts](docs/screenshots/recruiter-dashboard.png) | ![Applicants page with status controls](docs/screenshots/applicants.png) |

<p align="center"><img src="docs/screenshots/mobile-jobs.png" alt="Job search on a phone" width="260"></p>

## Features

**Everyone**
- Search jobs by keyword and location, filter by job type, page through results.
- The search lives in the URL (`/jobs?keyword=react&jobType=remote&page=2`), so results are shareable and the Back button works.
- Job pages with salary, skills and posting date; "Back to jobs" returns to the same search.

**Accounts**
- Sign up as a **job seeker** or a **recruiter**; log in and out; the session survives page reloads.
- Protected pages send logged-out visitors to login, then back to the page they wanted; each role has its own dashboard, and other roles see a 403 page.
- Profile page: name, headline, location and (job seekers) skills; changes appear across the app immediately.

**Job seekers**
- Save a resume on your profile (upload, view, replace, remove) and apply in one click with it, or upload a different PDF; optional cover note; upload progress.
- Instant file checks (PDF, 5 MB); server errors such as "not a valid PDF" appear under the field.
- Dashboard with totals per status and every application; job pages show "You applied" and the current status.

**Recruiters**
- Post, edit and delete jobs (with confirmation); only the job's owner sees Edit/Delete.
- Dashboard with applicant counts per job ("3 applicants · 1 shortlisted").
- Applicants page: profile, email, skills, cover note and resume for each applicant; change status and filter by status.

**Quality**
- Loading skeletons, empty states and error states with "Try again" on every data view; an error page instead of a blank screen if a page crashes.
- Responsive (phone, tablet, desktop) with a mobile menu; accessible (labelled fields, keyboard-friendly dialogs, skip link, reduced motion respected).
- Each page's code is downloaded only when first visited.
- 35 component and unit tests, an end-to-end smoke test, CI on every push.

## Architecture

```mermaid
flowchart LR
    U(["Browser"])
    subgraph Render["Render (free tier)"]
        FE["Frontend (this repo)<br/>React SPA, static site on a CDN"]
        BE["Backend API<br/>Express 5 in Docker"]
    end
    subgraph Atlas["MongoDB Atlas"]
        DB[("Database<br/>users, jobs, applications")]
        FS[("GridFS<br/>resume PDFs")]
    end
    U -- "1. downloads HTML, JS, CSS" --> FE
    U -- "2. JSON over HTTPS<br/>Authorization: Bearer JWT" --> BE
    BE -- "Mongoose" --> DB
    BE -- "file streams" --> FS
```

**How the pieces fit together**

- **The frontend is only static files** (HTML, JS, CSS) built by Vite and served from Render's CDN. All routing happens in the browser with React Router; Render rewrites every path to `index.html` so links like `/jobs/123` work when opened directly.
- **The browser calls the API directly** at `VITE_API_URL` over HTTPS with JSON. The API allows only this site's origin (CORS) and enforces every rule; the frontend's route guards only decide what to show.
- **Login** returns a JWT. The frontend keeps it in `localStorage` and the logged-in user in React Context, and an Axios interceptor sends `Authorization: Bearer <token>` with every request. If the API ever answers `401`, the session is cleared and protected pages redirect to login.
- **The API** reads and writes MongoDB Atlas (users, jobs, applications) and stores resume PDFs in GridFS. The frontend never talks to the database. See the [backend README](https://github.com/sudhan-murugan/jobconnect-backend#architecture) for the request pipeline and data model.

### Inside the frontend

```mermaid
flowchart TB
    P["Pages<br/>JobsPage, ApplicantsPage, ProfilePage..."]
    G["Route guards<br/>ProtectedRoute, RoleRoute, GuestRoute"]
    C["Components<br/>JobCard, JobForm, ApplyDialog..."]
    H["Hooks<br/>useAuth, useFetch, useFlashMessage"]
    X["AuthContext<br/>current user, login, logout"]
    S["Services<br/>jobService, applicationService, userService"]
    A["api.js (Axios)<br/>base URL, JWT interceptor, 401 handling"]
    API[("JobConnect API")]
    G --> P
    P --> C
    P --> H
    C --> H
    H --> X
    H --> S
    X --> S
    S --> A
    A --> API
```

- **Pages and components** only render UI. **Hooks** hold the logic (`useFetch` loads data; `useAuth` reads the session). **Services** are the only place that knows API URLs and response shapes, and all of them go through one Axios instance in `api.js`.
- **`useFetch`** refetches when its inputs change, cancels outdated requests with `AbortController` (so a slow old response never overwrites newer results), keeps previous results on screen while the next page loads, and exposes `reload()` for "Try again".
- **Resumes are private**, so they can't be plain links: `openPdfInNewTab()` downloads the PDF with the login token as a `Blob` and opens it from a temporary object URL.

## API summary

The frontend uses these endpoints (full details and "Try it out" in [Swagger](https://jobconnect-api-st5u.onrender.com/api/docs)):

| Area | Endpoints |
| --- | --- |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Jobs | `GET /api/jobs` (search, filters, pagination), `GET /api/jobs/:id`, `POST /api/jobs`, `PUT /api/jobs/:id`, `DELETE /api/jobs/:id`, `GET /api/jobs/mine` |
| Applications | `POST /api/jobs/:id/apply` (multipart: PDF or profile resume), `GET /api/applications/me`, `GET /api/jobs/:id/applications`, `PATCH /api/applications/:id/status`, `GET /api/applications/:id/resume` |
| Profile | `PUT /api/users/me`, `POST` / `GET` / `DELETE /api/users/me/resume` |
| Health | `GET /health` (used by the "API online" indicator) |

Errors come back as `{ message, details: [{ field, message }] }`; forms show each `details` entry under the matching input.

## Tech stack

| Area | Technology |
| --- | --- |
| UI | React 19, Tailwind CSS v4 |
| Build | Vite |
| Routing | React Router (lazy-loaded routes, URL search params for filters) |
| Data | Axios with interceptors; a small `useFetch` hook |
| State | React Context (auth) and component state |
| Testing | Vitest, React Testing Library, jsdom; Playwright smoke test |
| Quality and delivery | ESLint, GitHub Actions CI, Render static site |

## Routes

| Path | Who can see it |
| --- | --- |
| `/` | Everyone |
| `/jobs`, `/jobs/:id` | Everyone |
| `/login`, `/register` | Logged-out visitors |
| `/profile` | Logged-in users |
| `/seeker/dashboard` | Job seekers |
| `/recruiter/dashboard`, `/recruiter/jobs/new` | Recruiters |
| `/recruiter/jobs/:id/edit`, `/recruiter/jobs/:id/applicants` | The recruiter who posted the job |

## Getting started

### Prerequisites

- Node.js 22.22 or newer
- The [backend](https://github.com/sudhan-murugan/jobconnect-backend) running locally (default `http://localhost:5000`), with demo data from `npm run seed`

### Setup

```bash
git clone https://github.com/sudhan-murugan/jobconnect-frontend.git
cd jobconnect-frontend
npm install
cp .env.example .env   # points the app at the backend
npm run dev            # http://localhost:5173
```

The footer shows **API online** when the frontend can reach the backend.

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |
| `npm test` | Run the tests once |
| `npm run test:watch` | Re-run tests on file changes |
| `npm run smoke` | End-to-end smoke test of a running site and API in Chrome |

### Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | no | `http://localhost:5000` | Backend address (no trailing slash) |

Vite bakes `VITE_*` variables into the JavaScript at build time, so they are public; never put secrets in them.

## Testing

```bash
npm test   # 35 tests, a few seconds
```

Tests use **Vitest** with **React Testing Library**: components render in a simulated browser (jsdom) and are used the way a person would, by finding elements through their labels and roles, typing and clicking. Components get their auth state from a fake `AuthContext` value (`src/test/render.jsx`), so no backend is needed.

| Test file | What it checks |
| --- | --- |
| `src/routes/routeGuards.test.jsx` | Logged-out visitors go to login (and are sent back afterwards), the wrong role sees 403, logged-in users skip the login page |
| `src/pages/LoginPage.test.jsx` | Submits the credentials, disables the button while waiting, shows the API's error |
| `src/components/JobForm.test.jsx` | Builds the API payload, blocks invalid salaries, shows API errors under the right field, pre-fills when editing |
| `src/components/JobCard.test.jsx` | Shows a job's details, link, skills and salary |
| `src/utils/jobs.test.js` | Salary and date formatting, skill parsing, resume file checks |

**Smoke test:** `npm run smoke` drives a headless Chrome through a running site and API: API connection (CORS), deep links, search, logging in as each demo user, resume downloads, applicant review, the error page and the mobile layout.

```bash
npm run smoke   # local: site on :5173, API on :5000
BASE=https://jobconnect-cvu9.onrender.com API=https://jobconnect-api-st5u.onrender.com SMOKE_WRITE=0 npm run smoke
```

`SMOKE_WRITE=0` skips submitting an application, so a live demo isn't changed. GitHub Actions runs lint, tests and a production build on every push and pull request.

## Deployment

The site is a **static site on [Render](https://render.com)** (free, served from a CDN); the API is deployed separately (see the [backend README](https://github.com/sudhan-murugan/jobconnect-backend#deployment)).

1. Deploy the API first and note its URL.
2. In Render: **New > Blueprint**, pick this repository. Render reads `render.yaml`: it builds with `npm ci && npm run build` and serves `dist/`.
3. Set `VITE_API_URL` to the API's URL. Vite bakes it in at build time, so **redeploy after changing it**.
4. Set the API's `CORS_ORIGIN` to this site's URL; otherwise the browser blocks API calls (the footer then says "API offline").
5. Check it with the smoke test above.

`render.yaml` also rewrites every path to `index.html` (so deep links work), caches the hashed files in `/assets` for a year, and adds basic security headers.

## Project structure

```
src/
  components/  shared UI: layout and navbar, form controls, job cards, filters,
               pagination, dialogs, loading/empty/error states
  context/     AuthContext + AuthProvider (logged-in user, login/register/logout)
  hooks/       useAuth, useFetch, useDocumentTitle, useFlashMessage
  pages/       one component per route
  routes/      route guards: ProtectedRoute, RoleRoute, GuestRoute
  services/    api.js (Axios + interceptors), auth/job/application/user services,
               files.js (protected PDFs), tokenStorage.js
  utils/       roles, job types, application statuses, formatting helpers
  test/        test setup and render helpers
  App.jsx      route definitions (lazy-loaded pages, error boundaries)
  main.jsx     entry point
scripts/       smoke-test.mjs (npm run smoke)
docs/          screenshots used in this README
render.yaml    Render Blueprint (static site, SPA rewrite, headers)
```

Test files sit next to the code they test, named `*.test.js(x)`.

## Possible improvements

- **Data:** TanStack Query for caching and background refetching instead of the hand-written `useFetch`.
- **Auth:** httpOnly cookies or refresh tokens instead of a token in `localStorage`.
- **Testing:** a fuller Playwright end-to-end suite running in CI against a seeded test deployment.
- **UX:** toast notifications, saved searches and job alerts, dark mode.
