# LifeOS

**A personal operating system: goals → milestones → tasks → a realistic day.**

[![CI](https://github.com/rinatwebric/lifeos/actions/workflows/ci.yml/badge.svg)](https://github.com/rinatwebric/lifeos/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-live-0a0a0a)](https://lifeos-sepia-mu.vercel.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-0a0a0a)](LICENSE)

[Русская версия](README.md)

![LifeOS dashboard](docs/assets/portfolio/dashboard.png)

LifeOS connects long-term goals, recurring habits and daily planning in one product.
The point is not another task list — it is answering “what actually fits into today”
with real availability, deadlines and already booked blocks.

Built as a full-stack product: a React 19 SPA, Supabase (Auth + Postgres with RLS +
Edge Function), a deterministic planner, and an AI assistant that **proposes** changes
but never applies them without user approval.

## Live demo

**https://lifeos-sepia-mu.vercel.app**

Click **“Explore the demo account”** on the sign-in screen. The demo account is shared:
other visitors can edit its data. It can be restored with `node scripts/seed-demo.mjs`
(`--dry-run` first, then `--clean`).

## Features

- **Goals:** CRUD, statuses, archives, progress manually or from milestones.
- **Milestones:** CRUD, ordering, completion, automatic goal progress.
- **Tasks:** CRUD, priorities, filters, search, rescheduling, daily/weekly/weekday recurrence.
- **Planner:** day/week views, manual time blocks, conflict checks, generated plan where
  every slot comes with an explanation.
- **Habits:** schedules, pauses, logs, streaks and completion rate across schedule history.
- **Analytics:** day/week/month/year by tasks, goals, categories and habits; deterministic
  weekly review.
- **AI assistant:** chat, strict JSON Schema, 9 tools, review dialog to accept all, accept
  selected or reject; 50 messages/day. The provider is OpenAI-compatible and env-swappable;
  the demo runs on Groq free-tier GPT-OSS 120B.
- **UI:** instant EN/RU switching, browser language on sign-in, light/dark theme, mobile-first.

## Stack

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · React Router 7 · TanStack Query 5 ·
React Hook Form + Zod · Supabase (Auth, Postgres, RLS, Edge Functions) · Recharts ·
Vitest + Testing Library · Playwright · Vercel

## Architecture

```mermaid
flowchart LR
  U[React SPA] -->|JWT| S[Supabase Auth]
  U -->|PostgREST| D[(Postgres + RLS)]
  U -->|chat| E[Edge Function ai-assistant]
  E -->|strict JSON schema| L[LLM provider]
  E -->|proposal| U
  U -->|approve actions| D
```

- **RLS everywhere:** every user table is scoped to `auth.uid()`; `service_role` is never
  used in the frontend or scripts.
- **AI proposes, the user decides:** the model returns typed actions, the server validates
  them with a strict schema, the user chooses what to apply.
- **Deterministic planner:** slots are derived from availability windows, durations and
  deadlines; each slot is explainable.
- **Typed i18n:** a single `Messages` object, no runtime i18n library, instant switching,
  synchronized `html lang`.
- **Data layer:** TanStack Query with explicit cache updates after mutations.

## Screenshots

| Sign in | Planner |
| --- | --- |
| ![Sign in](docs/assets/portfolio/sign-in.png) | ![Planner](docs/assets/portfolio/planner.png) |

| Goals | Mobile |
| --- | --- |
| ![Goals](docs/assets/portfolio/goals.png) | ![Mobile dashboard](docs/assets/portfolio/mobile.png) |

## Run locally

Requirements: Node.js **>= 22.12**, npm 11+, a Supabase project.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:5173. Without `.env.local` the app shows a “Supabase is not
connected” banner.

| Variable | Source | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API | public URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API | public anon key, safe only with RLS |
| `VITE_DEMO_EMAIL` / `VITE_DEMO_PASSWORD` | demo account | enables the demo button |

AI provider keys and `service_role` stay in the Supabase Edge Function environment.

## Quality

- **905 unit tests** across 96 files: domain logic, hooks, components, i18n, Edge Function.
- **Playwright E2E:** auth, goals, tasks, dashboard, planner, habits, i18n; live specs need
  a dedicated e2e user and are skipped without secrets.
- **CI:** GitHub Actions on every push to `main` — `typecheck`, `test`, `build`.
- **SQL checks:** `scripts/verify-habit-history.mjs` (PGlite: migrations, two-user RLS,
  rollback) and `scripts/verify-rls.mjs`.

## Demo keep-alive

The Supabase free project pauses after a week without activity. A Vercel Cron runs
`GET /api/keepalive` once a day; it performs a lightweight PostgREST read on
`profiles` (RLS returns an empty list), which counts as project activity.

- Schedule: `0 4 * * *` UTC in `vercel.json`.
- Manual check: https://lifeos-sepia-mu.vercel.app/api/keepalive
- Requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel.

If the project still sleeps, restore it in the Supabase dashboard (Settings → General).
For real clients, Supabase Pro removes pausing and adds backups.

## Known limitations

- Email confirmation is disabled and no email is sent; password reset is handled through
  the Supabase dashboard. Owner’s decision, not an unnoticed bug.
- The demo account is shared and mutable; a read-only snapshot is the next step.
- Supabase free tier sleeps after inactivity, so the first request may be slow.
- The AI assistant is limited to 50 messages per user per day; the demo uses Groq's free
  tier, so provider limits can briefly return "temporarily unavailable".

## Docs

- [PRD](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)

## License

[MIT](LICENSE) © 2026 Rinat
