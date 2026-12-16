# On-Time

*For all time.* — A mobile-first Progressive Web Application (PWA) for working students to track lates, absences, overtime hours, completed make-up duties, remaining obligations, and statistical forecasts.

## Technology Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS, shadcn/ui primitives, Lucide React
- **State & Forms**: React Router, TanStack Query, React Hook Form, Zod
- **Charts & Dates**: Recharts, date-fns
- **PWA**: `vite-plugin-pwa` (Workbox precaching, offline viewing, local pending-entry queue)
- **Backend**: Supabase (PostgreSQL, Authentication, Row Level Security)
- **Testing**: Vitest, React Testing Library, Playwright

## Environment Variables

Copy `.env.example` to `.env.local` for local development:

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-public-anon-or-publishable-key>
```

> **Security rule**: Never place `service_role` or secret keys in frontend environment variables (`VITE_*`) or client code.

## Database Setup (Supabase)

Run the SQL migrations in `supabase/migrations/` **in order** inside your Supabase Dashboard SQL Editor (or via Supabase CLI):

1. `supabase/migrations/0001_initial_schema.sql` — Tables, constraints, indexes, `updated_at` triggers, and `handle_new_user()` profile/settings trigger.
2. `supabase/migrations/0002_rls_policies.sql` — Enables RLS across all tables (`authenticated` read-only presets; strict `auth.uid()` owner isolation for student records).
3. `supabase/migrations/0003_seed_department_presets.sql` — Provisional department presets (`UEA = 4h`, `LATE_10M = 2h`; unconfirmed categories left `NULL`).
4. `supabase/migrations/0004_table_grants.sql` — Least-privilege table `GRANT`s for `authenticated` and `REVOKE ALL` for `PUBLIC`/`anon`.

## Local Commands

```powershell
npm install              # Install dependencies
npm run dev              # Start Vite development server
npm run typecheck        # Strict TypeScript check
npm test                 # Run Vitest unit and integration suite
npm run build            # Production build + PWA service worker & manifest
npm run test:e2e         # Run Playwright end-to-end tests against production preview
node scripts/verify-rls.mjs  # Verify live 2-account RLS isolation against Supabase
```

## Deployment (Vercel + Supabase Cloud)

1. **Supabase Cloud**:
   - Confirm all 4 SQL migrations in `supabase/migrations/` have been applied.
   - In **Authentication → URL Configuration**, set **Site URL** to your production Vercel URL (`https://<your-app>.vercel.app`) and add `https://<your-app>.vercel.app/**` (plus `http://localhost:5173/**` for local dev) to **Redirect URLs**.
   - Ensure **Confirm email** is enabled for production sign-ups in **Authentication → Sign In / Providers → Email**.
2. **Vercel**:
   - Import the repository in Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
   - Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in **Project Settings → Environment Variables**.
   - `vercel.json` handles SPA route rewrites (`/index.html`), security headers, and `no-cache` headers for `/sw.js` and `/manifest.webmanifest`.
   - You do not need the Vercel Supabase Marketplace integration; setting `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` manually is sufficient.
