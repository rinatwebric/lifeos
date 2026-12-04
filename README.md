# LifeOS

**Личная операционная система: цели → этапы → задачи → реальный день.**

[![CI](https://github.com/rinatwebric/lifeos/actions/workflows/ci.yml/badge.svg)](https://github.com/rinatwebric/lifeos/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-live-0a0a0a)](https://lifeos-sepia-mu.vercel.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-0a0a0a)](LICENSE)

[English version](README.en.md)

![LifeOS dashboard](docs/assets/portfolio/dashboard.png)

LifeOS соединяет долгосрочные цели, повторяющиеся привычки и планирование дня в один
продукт. Задача не в том, чтобы добавить ещё один список дел, а в том, чтобы ответить
на вопрос «что реально влезет в сегодняшний день» — с учётом доступного времени,
дедлайнов и уже занятых блоков.

Проект вырос из pet-проекта в полноценное full-stack приложение: React 19 SPA,
Supabase (Auth + Postgres с RLS + Edge Function), детерминированный планировщик
и AI-помощник, который **предлагает** изменения, но ничего не применяет без
подтверждения пользователя.

## Демо

**Live:** https://lifeos-sepia-mu.vercel.app

На экране входа — **«Explore the demo account»**: общий демо-аккаунт с примерами
целей, задач и блоков. Данные демо-аккаунта общие и могут меняться другими
посетителями; восстановить их можно скриптом `node scripts/seed-demo.mjs`
(сначала `--dry-run`, затем `--clean`).

> Демо не read-only: это осознанный компромисс, чтобы показать реальные CRUD и
> применение AI-предложений без отдельного стенда.

## Что умеет

| Область | Возможности |
| --- | --- |
| Цели | CRUD, статусы, архивирование, прогресс вручную или по этапам |
| Этапы | CRUD, порядок, завершение, пересчёт прогресса цели |
| Задачи | CRUD, приоритеты, фильтры, поиск, перенос даты, повторения (daily/weekly/weekdays) |
| Планировщик | День/неделя, ручные блоки, проверка конфликтов, генерация плана с объяснением каждого слота |
| Привычки | Расписание, паузы, логи, серии и completion rate по историческим версиям расписания |
| Аналитика | День/неделя/месяц/год, задачи, цели, категории, привычки, weekly review без модели |
| AI-помощник | Чат, strict JSON Schema, 9 инструментов, окно ревью: принять всё / выборочно / отклонить. Провайдер — OpenAI-compatible, переключается env; демо работает на бесплатной Groq GPT-OSS 120B |
| Интерфейс | EN/RU без перезагрузки, язык браузера на входе, светлая/тёмная тема, mobile-first |

## Стек

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · React Router 7 · TanStack Query 5 ·
React Hook Form + Zod · Supabase (Auth, Postgres, RLS, Edge Functions) · Recharts ·
Vitest + Testing Library · Playwright · Vercel

## Архитектура

```mermaid
flowchart LR
  U[React SPA] -->|JWT| S[Supabase Auth]
  U -->|PostgREST| D[(Postgres + RLS)]
  U -->|chat| E[Edge Function ai-assistant]
  E -->|strict JSON schema| L[LLM provider]
  E -->|proposal| U
  U -->|approve actions| D
```

- **RLS на всех пользовательских таблицах:** `user_id = auth.uid()`; `service_role`
  не используется ни во frontend, ни в скриптах.
- **AI только предлагает:** модель возвращает типизированные действия, сервер
  валидирует их схемой, пользователь выбирает, что применить.
- **Планировщик детерминирован:** слоты считаются по доступным окнам, длительности
  и дедлайнам; каждый слот объясним, без «магии».
- **Типизированная i18n:** один `Messages`-объект без внешней библиотеки, мгновенное
  переключение, `html lang` синхронизирован.
- **Данные и кэш:** TanStack Query, явные обновления после мутаций, оптимистичные
  состояния там, где они безопасны.

## Скриншоты

| Вход | Планировщик |
| --- | --- |
| ![Sign in](docs/assets/portfolio/sign-in.png) | ![Planner](docs/assets/portfolio/planner.png) |

| Цели | Mobile |
| --- | --- |
| ![Goals](docs/assets/portfolio/goals.png) | ![Mobile dashboard](docs/assets/portfolio/mobile.png) |

## Быстрый старт

Требования: Node.js **>= 22.12** (проверено на 24.x), npm 11+, аккаунт Supabase.

```bash
npm install
cp .env.example .env.local   # Windows: Copy-Item .env.example .env.local
npm run dev
```

http://localhost:5173. Без заполненного `.env.local` приложение показывает баннер
«Supabase is not connected» — это ожидаемо.

| Переменная | Где взять | Примечание |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API | публичный URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API | публичный anon key, безопасен только с RLS |
| `VITE_DEMO_EMAIL` / `VITE_DEMO_PASSWORD` | демо-аккаунт Supabase | включает кнопку demo на входе |

Ключи AI-провайдера и `service_role` живут только в окружении Supabase Edge Function.

## Скрипты

| Команда | Что делает |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check + production build |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | ESLint |
| `npm test` | Vitest: unit + RTL |
| `npm run test:e2e` | Playwright (нужен `npx playwright install chromium` и `.env.e2e`) |

## Качество

- **905 unit-теста** в 96 файлах: доменные функции, хуки, компоненты, i18n, Edge Function.
- **E2E Playwright:** auth, goals, tasks, dashboard, planner, habits, i18n; live-тесты
  требуют отдельного e2e-пользователя и скипаются без секретов.
- **CI:** GitHub Actions на каждый push в `main` — `typecheck`, `test`, `build`.
- **SQL-проверки:** `node scripts/verify-habit-history.mjs` (PGlite, миграции, RLS двух
  пользователей, rollback) и `node scripts/verify-rls.mjs`.

## Keep-alive демо

Free-проект Supabase засыпает после недели без активности. Vercel Cron раз в сутки
вызывает `GET /api/keepalive`: функция делает лёгкий PostgREST-запрос к `profiles`
(RLS возвращает пустой список) и тем самым отмечает активность проекта.

- Расписание: `0 4 * * *` UTC в `vercel.json`.
- Проверить вручную: https://lifeos-sepia-mu.vercel.app/api/keepalive
- Нужны env `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` в Vercel (те же, что у клиента).

Если проект всё-таки уснул — разбудить в Supabase Dashboard (Settings → General).
Для реальных клиентов лучше Supabase Pro: пауз нет, есть бэкапы.

## Ограничения

- Подтверждение email выключено: письма не уходят, восстановление пароля через
  Supabase Dashboard. Это решение владельца, а не незамеченный баг.
- Демо-аккаунт общий и изменяемый; идеальный вариант на будущее — read-only снапшот.
- Free-план Supabase засыпает после периода неактивности; первый запрос после сна
  может быть медленным.
- Лимит AI-помощника — 50 сообщений в сутки на пользователя; демо использует
  free tier Groq, поэтому при лимитах провайдера возможен временный «недоступен».

## Документация

- [PRD](docs/PRD.md) — продуктовые требования.
- [ARCHITECTURE](docs/ARCHITECTURE.md) — слои, решения, инварианты.
- [ROADMAP](docs/ROADMAP.md) — этапы.
- [Progress](docs/progress.md) — журнал разработки.

## Лицензия

[MIT](LICENSE) © 2026 Rinat
