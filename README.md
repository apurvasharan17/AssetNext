# AssetFlow — Next.js (TypeScript)

Enterprise asset & resource management. This is the full-stack Next.js version of
AssetFlow: the React frontend and the Express + MongoDB backend now live in **one**
Next.js App Router project, so there is a single app to run and a single Vercel
deployment.

- **Next.js 16** (App Router, Turbopack) · **React 19** · **TypeScript (strict)**
- **MongoDB + Mongoose 8** · **JWT** auth · **bcryptjs** password hashing

---

## 1. Run it locally

Prerequisites: **Node 20+** and a MongoDB database, either local
(`mongodb://127.0.0.1:27017`) or a free MongoDB Atlas cluster.

```bash
npm install
cp .env.example .env.local    # then edit MONGO_URI and JWT_SECRET
npm run seed                  # loads demo data (WIPES the database — dev only)
npm run dev                   # http://localhost:3000
```

Demo accounts (password `demo123`):

| Role          | Email                  |
|---------------|------------------------|
| Admin         | admin@assetflow.io     |
| Asset Manager | manager@assetflow.io   |
| Dept. Head    | head@assetflow.io      |
| Employee      | raj@assetflow.io       |

Health check: `GET http://localhost:3000/api/health` → `{ "ok": true }`

Other scripts: `npm run build` (production build), `npm start` (serve the build),
`npm run typecheck` (strict `tsc`).

### Environment variables

| Variable       | Required | Purpose |
|----------------|----------|---------|
| `MONGO_URI`    | yes      | MongoDB connection string |
| `JWT_SECRET`   | yes in production | Signs login tokens. Use a long random string. |
| `JWT_EXPIRES`  | no       | Token lifetime, default `7d` |
| `APP_TIMEZONE` | no       | Timezone for server-written times (booking messages, heatmap). Default `Asia/Kolkata` |
| `CRON_SECRET`  | no       | Protects `/api/cron/reminders` if you schedule it |

`.env.local` is git-ignored. **Never commit real credentials.**

---

## 2. Deploy to Vercel

1. Push this project to a GitHub repo.
2. In Vercel: **Add New → Project → import the repo**. The framework is detected
   as Next.js; keep the default build settings.
3. Under **Settings → Environment Variables**, add `MONGO_URI` and `JWT_SECRET`
   (plus any optional ones above).
4. **MongoDB Atlas → Network Access → allow `0.0.0.0/0`**. Vercel functions don't
   have fixed IPs, so Atlas has to accept connections from anywhere (the username
   and password still protect the database).
5. Deploy. To load demo data into the production database, run `npm run seed`
   once from your machine with `MONGO_URI` pointing at that database.

---

## 3. Project structure

```
src/
├─ app/
│  ├─ layout.tsx               # root layout: fonts, global CSS, providers
│  ├─ providers.tsx            # AuthProvider + ToastProvider (client)
│  ├─ globals.css              # design system (unchanged from the Vite app)
│  │
│  ├─ (auth)/                  # public screens — route group, no URL prefix
│  │  ├─ login/page.tsx
│  │  ├─ signup/page.tsx
│  │  └─ forgot-password/page.tsx
│  │
│  ├─ (app)/                   # signed-in screens
│  │  ├─ layout.tsx            # RequireAuth + sidebar shell
│  │  ├─ page.tsx              # /            Dashboard
│  │  ├─ assets/               # /assets      Asset Directory
│  │  ├─ allocations/          # /allocations Allocation & Transfer
│  │  ├─ bookings/             # /bookings    Resource Booking
│  │  ├─ maintenance/          # /maintenance Maintenance
│  │  ├─ audits/               # /audits      Audit Cycles
│  │  ├─ reports/              # /reports     (Admin, Asset Manager, Dept. Head)
│  │  ├─ activity/             # /activity    Logs & Notifications
│  │  └─ organization/         # /organization (Admin)
│  │
│  ├─ api/                     # HTTP layer — thin Route Handlers only
│  │  ├─ auth/{login,signup,me,forgot-password}/route.ts
│  │  ├─ assets/route.ts, assets/[id]/route.ts, assets/[id]/history/route.ts
│  │  ├─ maintenance/[id]/[action]/route.ts
│  │  ├─ ... one folder per endpoint (see API.md)
│  │  └─ [...slug]/route.ts    # JSON 404 for unknown /api paths
│  │
│  └─ backend/                 # server-only code — NOT routable (no page/route files)
│     ├─ config.ts             # env config, read lazily
│     ├─ lib/
│     │  ├─ db.ts              # cached Mongoose connection (serverless-safe)
│     │  ├─ http.ts            # route() wrapper, HttpError, central error mapping
│     │  ├─ auth.ts            # signToken, requireAuth, requireRole, authorize
│     │  ├─ activity.ts        # log() + notify()
│     │  └─ time.ts            # timezone-aware formatting
│     ├─ models/               # Mongoose schemas + TypeScript interfaces
│     ├─ services/             # business rules, one file per module
│     └─ seed.ts               # demo data (npm run seed)
│
├─ components/                 # AppShell, guards, ui kit, BrandSide
├─ context/AuthContext.tsx     # session state, login/signup/logout, hasRole
├─ lib/api/                    # typed fetch client + per-module services
└─ types/index.ts              # API response types shared by all screens
```

**How a request flows:** a screen calls `assetService.create()` →
`fetch('/api/assets')` → `app/api/assets/route.ts` → `authorize(req, 'Admin', 'Asset Manager')` →
`services/asset.service.ts#createAsset` → Mongoose. Route files only handle HTTP
(auth, params, status codes); every business rule (double-allocation conflict,
booking overlap, maintenance state machine, audit close-out) lives in `services/`.

---

## 4. What changed from the Vite + Express version

| Before | Now |
|---|---|
| Two apps: Vite frontend + Express API, linked through CORS | One Next.js app; the API is same-origin under `/api` |
| `react-router-dom` routes in `App.jsx` | File-based routes in `src/app` |
| Express routers + `wrap()` + error middleware | Route Handlers + the `route()` wrapper in `backend/lib/http.ts` |
| `requireAuth` / `requireRole` middleware | `authorize(req, ...roles)`, called at the top of each handler |
| `mongoose.connect()` once at boot | Cached connection reused across serverless invocations |
| `setInterval` booking reminders every minute | Run on each notifications fetch (throttled to once a minute), plus an optional `/api/cron/reminders` endpoint |
| JavaScript | TypeScript, `strict: true` |
| In-browser mock mode (`VITE_USE_MOCK`) | Removed. The app always uses the real API, so you need MongoDB. |
| Google Fonts `<link>` | Self-hosted via `@fontsource` packages |

Fixes made along the way:
- **Timezone:** Vercel runs in UTC, so booking messages and the booking heatmap
  now use `APP_TIMEZONE` instead of the server's local clock.
- **Dashboard "Active Bookings":** this counted every non-cancelled booking ever
  made, including past ones. It now counts only bookings that haven't ended yet.
- **Reminders:** each booking is claimed atomically, so concurrent sweeps can't
  send the same reminder twice.
- **Database down:** returns `503 Database unavailable` instead of a raw driver error.

### Booking reminders on Vercel
Serverless functions don't keep a process alive, so the old `setInterval` can't
run there. Reminders are swept whenever a signed-in user loads any page (the app
fetches notifications on every navigation). For guaranteed timing, call
`GET /api/cron/reminders` every minute from a scheduler. That can be Vercel Cron
on a Pro plan (Hobby plans only allow daily cron jobs) or any external cron
service, sending `Authorization: Bearer <CRON_SECRET>`.
