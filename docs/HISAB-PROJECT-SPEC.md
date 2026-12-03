# HISAB Project Specification and Repository Analysis

This document records the product behavior established in the repository's README and the architecture observed in the current source. It is a snapshot of the implementation at the time of writing, not a claim that every future product decision has been settled. Challenge requirements are tracked separately in [CHALLENGE-SPEC.md](./CHALLENGE-SPEC.md).

## Product overview

HISAB is a mobile-first personal finance app for tracking income, expenses, savings, money lent and borrowed, and the running costs and documents of bikes and cars. It displays money in Bangladeshi Taka (৳) and uses Bangladesh time for "today" and the current month. The site can be installed as a home-screen app, but its data and page operations require an internet connection.

The documented product rules include:

- Monthly savings are income minus expenses for that month. Total savings are all income minus all expenses, adjusted for unpaid lent and borrowed balances. These totals are derived from records rather than stored.
- Every money movement is represented once in a `Transaction`. Vehicle expenses are expense transactions linked to a vehicle; fuel records also carry fuel details. This prevents duplicate totals.
- Fuel amounts can be derived from any two of cost, price per liter, and liters. If all three are entered, cost and liters take precedence.
- Mileage is measured reliably between full-tank entries when possible; otherwise it is estimated from consecutive odometer entries. The first entry has no mileage. Average mileage prefers reliable measurements when available.
- Lending is not an expense and borrowing is not income. Partial repayments update outstanding balances. Writing off an unpaid lent amount creates a linked expense; undoing the write-off removes that linked expense.
- A vehicle with linked expenses cannot be deleted. Archiving hides it from active lists while retaining financial history. Turning a module off only hides it.
- Existing legacy fuel entries are copied into transactions on first authenticated use; the old collection is retained.
- Vehicle documents are private files; the file endpoint checks ownership. Uploads are limited to 4 MB and checked by content type.

The README also documents email/password authentication, optional Google sign-in, private Vercel Blob storage in production, local `.data` file storage, and MongoDB replica-set requirements for transactional signup.

## Current stack and application shape

- **Framework:** Next.js 16.4.6 App Router, React 19.3, TypeScript 5.
- **UI:** Tailwind CSS 4, Base UI through shadcn/ui components, React Hook Form, Zod, Recharts, and Sonner.
- **Authentication:** Better Auth 1.7 using email/password and optional Google OAuth.
- **Database:** MongoDB Atlas accessed by Mongoose for HISAB models and the MongoDB Node driver for Better Auth's adapter.
- **Files:** Vercel Blob for private production document storage; `.data` is used locally.
- **Deployment configuration:** Vercel, with `vercel.json` selecting Mumbai (`bom1`) to match the documented Atlas region.
- **Android shell:** Capacitor 9 wraps the deployed site in a native Android app. It loads the live Next.js app and does not bundle the server. See [ANDROID-APK.md](./ANDROID-APK.md).
- **Next.js configuration:** cache components, partial prefetching, React Compiler, offline support, and agent feedback are enabled in `next.config.ts`.

The route groups under `src/app` separate public/auth pages from the authenticated app shell. Most app pages are async Server Components. They load server data in `src/lib/data`, and pass serializable DTOs to interactive client components. A service worker provides offline shell behavior, but the README says financial records still require the network.

There are **no server actions** (`"use server"` functions) in the current source. Mutations use Route Handlers under `src/app/api`, called by client-side forms/actions.

## Authentication and request boundaries

- `src/lib/auth.ts` constructs Better Auth with the native MongoDB driver adapter, DB-backed rate limiting, cookie session caching (120 seconds), password length limits, and optional Google provider configuration.
- `src/app/api/auth/[...all]/route.ts` delegates Better Auth endpoints to the auth handler.
- `src/proxy.ts` performs quick redirects based on the presence of a session cookie. It is explicitly not the authorization boundary.
- `requireUser()` in `src/lib/session.ts` reads and verifies the current session for pages, redirects anonymous users to `/login`, and invokes the legacy fuel copy check.
- `withUser()` in `src/lib/api.ts` verifies a session, connects to MongoDB, invokes the fuel copy check, and maps known errors to JSON responses. Personal-data handlers must include `user.id` in data queries.
- Better Auth owns its `user`, `session`, `account`, `verification`, and `rateLimit` collections and creates supporting indexes in `src/lib/auth.ts`.

## Database connection and models

`src/lib/db.ts` maintains separate cached connections: Mongoose for app models and `MongoClient` for Better Auth. Both use `MONGODB_URI`; connection pool sizes are capped at five. `defineModel()` in `src/lib/models/define-model.ts` reuses production models and replaces them during development reloads.

| Model | Current purpose and notable fields |
| --- | --- |
| `UserSettings` | Per-user theme, module visibility, hidden categories/types, and legacy-fuel migration marker. |
| `Transaction` | User-owned income or expense with amount, date, category, optional vehicle link/type/fuel details, loan write-off link, or legacy fuel source id. Indexed for user/date, summaries, vehicle history, and duplicate protection. |
| `Loan` | User-owned lent/borrowed balance, person, date, repayments subdocuments, and optional write-off metadata. Optimistic concurrency protects concurrent repayment updates. |
| `Bike` | Vehicle record (bike or car), descriptive fields, archive state, and legacy default flag. Unique indexes constrain per-user names and defaults. |
| `FuelEntry` | Legacy fuel collection retained for one-time copy into transactions; no longer the current write model. |
| `BikeDocument` | Private file metadata with optional vehicle link, storage key, type, size, and upload timestamp. |

| `Challenge` | One attempt at a personal goal: name, description, free-text category, status (`active`/`completed`/`abandoned`), start date, optional end date, `endedOn`, embedded activities (tracking type, unit, target, weekdays), embedded achievement summary, `historyDeletedAt`, `seriesId` and `previousAttemptId`. Optimistic concurrency. Indexed by user/status/updated, user/series and user/previous attempt. |
| `ChallengeProgress` | One activity's record for one day (`value` or `completed`). Unique per user, challenge, activity and date; also indexed by user, challenge and date. No record means unrecorded. |

## Validation, data access, and domain logic

- Zod schemas shared across forms and APIs are in `src/lib/validators.ts`.
- Read/query modules and DTO mapping are in `src/lib/data/`.
- Finance summary math is in `src/lib/finance.ts`; loan balance and cash effect logic is in `src/lib/loans.ts`; fuel and mileage calculations are in `src/lib/mileage.ts`; vehicle totals are in `src/lib/vehicles.ts`; every Challenge figure (scheduled days, percentages, completion rate, coverage, summaries, chart series) is in `src/lib/challenges.ts`.
- API error and ownership wrapper utilities are in `src/lib/api.ts`.
- Dates and month boundaries are centralized in `src/lib/dates.ts`.
- Tests exist for models, summaries, finance, loans, challenges, mileage, and fuel validation.

## Pages and existing modules

| Page | Purpose |
| --- | --- |
| `/` | Public landing page; signed-in users are redirected to `/home`. |
| `/login`, `/signup` | Authentication forms. |
| `/contact` | Public contact page. |
| `/home` | Finance summary, total savings, loans summary, active challenges, analytics, and vehicle/fuel summaries, depending on module settings. |
| `/challenges` | Active challenges with per-activity progress, and completed/abandoned history. |
| `/challenges/[id]` | One challenge: per-activity results and charts, day-by-day records, progress entry, complete/abandon/restart, delete daily history, delete, and the attempts in its series. |
| `/expenses` | Monthly income/expense records, category breakdowns, add/edit/delete flows. Vehicle expenses appear here because they are transactions. |
| `/loans` | Lent and borrowed records, repayments, outstanding balances, write-off and undo flows. |
| `/bike` | Bikes and cars, vehicle expenses, fuel history, mileage, and vehicle summary. |
| `/settings` | Theme, module visibility, categories and vehicle types, account settings. |
| `/profile` | User profile, private document list/upload, and logout. |

### Finance

Finance is built around `Transaction`. Built-in and user-created categories are managed with settings and existing usage. Month and all-time summaries are computed from transaction rows. Vehicle fuel and other vehicle expenses are linked expenses rather than separate financial records. The legacy `Loan received` category is retained for older records; new lending/borrowing belongs in Loans.

### Bikes and cars

The UI retains historical names such as `Bike` and `/bike`, while the model supports both bike and car. Each vehicle has its own linked fuel and non-fuel expenses. Fuel entries enforce odometer ordering and duplicate protection. Vehicles with history can be archived and restored rather than deleted. The profile's document feature can optionally associate a document with a vehicle.

## API Route Handler inventory

Personal data handlers are wrapped with `withUser()` unless noted. The auth catch-all is Better Auth's own handler.

| Route | Methods | Responsibility |
| --- | --- | --- |
| `/api/auth/[...all]` | Better Auth handler | Signup, login, OAuth and session endpoints. |
| `/api/account/email` | `POST` | Account email change. |
| `/api/transactions` | `POST` | Create an income/expense transaction. |
| `/api/transactions/[id]` | `PATCH`, `DELETE` | Update/delete a transaction, with linked-record constraints. |
| `/api/transactions/summary` | `GET` | Finance summary data. |
| `/api/categories` | `DELETE` | Hide/delete a user category from choices. |
| `/api/settings` | `PATCH` | Update theme/module settings. |
| `/api/loans` | `POST` | Create a lent/borrowed record. |
| `/api/loans/[id]` | `PATCH`, `DELETE` | Update/delete a loan. |
| `/api/loans/[id]/repayments` | `POST` | Add repayment. |
| `/api/loans/[id]/repayments/[repaymentId]` | `DELETE` | Remove repayment. |
| `/api/loans/[id]/write-off` | `POST`, `DELETE` | Write off or undo the unpaid lent balance. |
| `/api/challenges` | `POST` | Create a challenge, or a restarted attempt (`restartOf`). |
| `/api/challenges/[id]` | `PATCH`, `DELETE` | Edit (activities locked once progress exists; dates and activities locked once ended), or permanently delete one attempt in a transaction. |
| `/api/challenges/[id]/status` | `POST` | Mark an active challenge completed or abandoned, saving its summary. |
| `/api/challenges/[id]/progress` | `PUT` | Save one day's records; an empty value clears a record. Recalculates the summary of an ended challenge. |
| `/api/challenges/[id]/history` | `DELETE` | Permanently delete the daily records of an ended challenge, keeping its summary. |
| `/api/bikes` | `POST` | Create a bike/car. |
| `/api/bikes/[id]` | `PATCH`, `DELETE` | Update or delete a vehicle subject to history rules. |
| `/api/bikes/[id]/archive` | `POST` | Archive or restore a vehicle. |
| `/api/vehicle-expenses` | `POST` | Create a non-fuel vehicle expense. |
| `/api/vehicle-expenses/[id]` | `PATCH`, `DELETE` | Update/delete a linked vehicle expense. |
| `/api/vehicle-expense-types` | `DELETE` | Hide a vehicle expense type from choices. |
| `/api/fuel` | `POST` | Create fuel entry as linked expense transaction. |
| `/api/fuel/[id]` | `PATCH`, `DELETE` | Update/delete fuel transaction. |
| `/api/documents` | `POST` | Validate and upload private document and save metadata. |
| `/api/documents/[id]` | `DELETE` | Delete document metadata and stored file. |
| `/api/documents/[id]/file` | `GET` | Serve a private document after ownership validation. |

### Challenges

Challenges are personal goals, independent of Finance, Loans and Vehicles. The module is toggleable in Settings (`modules.challenges`, on by default), has its own navigation tab and a Home summary. Product decisions and the implemented rules are in [CHALLENGE-SPEC.md](./CHALLENGE-SPEC.md#implemented-decisions-2026-11-28). Like the rest of the app, records need a network connection; only the app shell works offline.

