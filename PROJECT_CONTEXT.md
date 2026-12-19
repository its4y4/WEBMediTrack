# MediTrack – Project Context

Summary of decisions, implemented work and current state. General rules are in `CLAUDE.md` / `Backend/AGENTS.md`.

## Architecture decisions

- **Single `users` table** with `role` enum (`patient`, `tutor`, `supervisor`) + `account_status`, `language` (`fr`/`ar`), `phone`. No admin role; supervisors cannot self-register (created by seeder/team).
- **Treatments:** `treatment_schedules` → one medication each (a multi-medication treatment = several schedules). Frequency = `interval_days` (every N days from `start_date`); intake times in `schedule_times` (≥ 1 per schedule, checked in backend).
- **Doses:** one `dose_records` row per planned intake, unique `(treatment_schedule_id, scheduled_at)`, `planned_quantity` is a snapshot.
  - Statuses: `pending`, `taken`, `skipped` (patient declared "not taken"), `missed` (no answer, set **only by the system**).
  - "Late" is derived, not stored: confirmed > 30 min after `scheduled_at` (`DoseRecord::LATE_TOLERANCE_MINUTES`, same rule in `Frontend/src/retardPrise.js`).
- **Stock:** `stock_movements` is the source of truth (types `initial`, `refill`, `intake`, `reversal`, `correction`), append-only (model events block update/delete). `medications.current_stock` is a cached total, changed **only** through `App\Services\StockService` (transaction + `lockForUpdate`). `stock_unit` locked once movements exist. Stock may go negative ("à corriger").
- **Alerts** (`alerts`): types `missed_dose`, `low_stock`, `repeated_missed_doses`; severity `info/warning/critical`; status `new/reviewed/resolved`; unique `(dose_record_id, type)`. Alerts describe facts, never medical judgments.
- **Notifications:** Laravel built-in `notifications` table (database channel). No email, no PWA/installable app (out of scope).
- **Activity journal:** `activity_logs` (append-only, `UPDATED_AT = null`), written via `App\Services\ActivityLogger::log()`.
- **Authorization:** Policies (`MedicationPolicy`, `DoseRecordPolicy`, `AlertPolicy`) using `User::canViewPatient()` / `User::canManagePatientData($patient, $permission)`. Not visible → 404 (`denyAsNotFound`), visible but not allowed → 403. Tutor permissions = booleans on `care_relationships` (`can_confirm_doses`, `can_manage_medications`, `can_manage_treatments`, `can_manage_stock`), only for `status = active`. Supervisors are read-only (except alert review).
- **Auth:** Sanctum Bearer tokens. Token stored in `sessionStorage` (`meditrack_token`): survives F5, cleared when the tab closes. 401 → back to login.
- **API URL:** defined once in `Frontend/.env` (`VITE_API_URL`) + `Frontend/src/configApi.js` (`urlApi`). Frontend uses `fetch` (Axios installed but unused).

## Implemented features

- Migrations (11 MediTrack tables + `personal_access_tokens`), models with fillable/casts/relationships, demo seeder (`MediTrackDemoSeeder`: Fatima/Youssef patients, Ahmed tutor, Salma supervisor, password `password`).
- Auth: register (patient/tutor only), login (throttled 5/min), me, logout.
- Medications (create with initial stock, update, deactivate – no delete), treatment schedules (incl. `instructions`), today's doses, history, adherence (repeated forgetting = skipped + missed on ≥ 2 days at same time).
- Dose answering (`POST /api/doses`, `taken|skipped`): patient or tutor with `can_confirm_doses`; `missed` dose answerable the same day (resolves its alert); always recorded even with insufficient stock.
- Stock: `/stock`, `/stock/{medication}/refill` (patient or tutor with `can_manage_stock`), `/stock/{medication}/movements` (anyone allowed to view). `estimated_days` (autonomy) in `MedicationResource`.
- Alerts: low-stock alerts created/updated/resolved automatically (`AlertService::syncLowStock`); supervisor review `PATCH /api/alerts/{alert}/review` (+ buttons in `SuiviPatients.jsx`).
- Tutor space: "Prises du jour" with "Confirmer la prise" / "Non prise" (with confirmation dialog) when `permissions.can_confirm_doses` is returned by `AccompagnementController@show`.
- Reminder engine (step 1): `php artisan meditrack:process-doses`, scheduled every minute (`routes/console.php`). Generates today's doses for all patients (`DoseGenerator`, also used by the dashboard), then reminder → follow-up after D1 → `missed` + alert + notifications to patient/tutors/supervisors after D1 + D2. Previous-day pending doses closed as `missed` silently. Delays in `config/meditrack.php` (D1 = 15 min, D2 = 30 min).
- Notifications bell (step 2): `NotificationController` (`GET /api/notifications`, `PATCH /api/notifications/{id}/read`, `PATCH /api/notifications/read-all`) + `ClocheNotifications.jsx` in patient/tutor/supervisor headers and the tutor "Notifications" page. Buttons follow each notification's `actions` (`answer_dose`, `view_patient`, `view_alert`) and `dose_open`.

## Backend ↔ frontend integration details

- Headers: `Accept: application/json`, `Authorization: Bearer <token>`. CORS restricted to the React dev origins (`config/cors.php`).
- Frontend sends `skipped` for "J'ai oublié"; `missed` is displayed "Sans réponse"; alert type `missed_dose` displayed "Prise non confirmée".
- `POST /api/doses` response includes `stock.needs_correction` → frontend shows a "stock insuffisant" message.
- Bell answering a dose dispatches `window` event `meditrack:dose-answered`; `TableauDeBord.jsx` listens and reloads immediately. `TableauDeBord` helpers: `estOuverte` (pending|missed), `aRegulariser` (time passed or missed).
- Translations: `src/langue.js` keyed by French text (fallback to French); hooks renamed `useLangue`, `useDonnees`.
- Dev setup: 3 terminals – `php artisan serve`, `npm run dev`, `php artisan schedule:work`. Restart `npm run dev` after editing `.env`. New machine: `composer install`, `npm install`.

## Important bugs fixed

- 3 migrations were empty (code never pasted) → fixed + `migrate:fresh`.
- Dose refused when stock too low → now always recorded (stock may go negative).
- "J'ai oublié" saved as `missed` → now `skipped` with `confirmed_at`/`confirmed_by`.
- `StockController` had no routes; refill button hidden ("indisponible avec cette version de l'API") → routes added, button and stock history always shown.
- `instructions` never saved → saved + form field + display.
- Hard-coded API URL in ~15 files → centralized.
- F5 logged users out → `sessionStorage`.
- 21 pre-existing ESLint errors (duplicate keys in `langue.js`, hook naming, setState in effect) → 0 errors.
- Frontend marked doses late after 1 minute → aligned with backend 30-min rule.
- Open low-stock alert not updated when stock got worse → `syncLowStock` updates severity/message.
- `install:api` crash (`ignoresExtraArguments()`) → package updated mid-process; rerun `php artisan migrate`.

## Current state

- Branch workflow: feature branch → PR into `main`. Recent branches: `corrections`, `tuteur-confirmation` (tested), `rappels` (step 1 engine tested via scheduler; step 2 bell delivered, testing pending).
- Lint: ESLint 0 errors. PHP files syntax-checked; manual end-to-end tests done for corrections and tutor confirmation.

## Remaining tasks / known issues

- **Step 3 – Web Push** (next): service worker, permission request, push via VAPID; action buttons ("J'ai pris" / "Pas prise" / "Voir") through **signed, expiring action URLs** (service worker cannot read the `sessionStorage` token). Buttons only in Chrome/Edge; browser must be running. Needs a `push_subscriptions` table (package migration) – confirm before adding.
- Confirm step 2 (bell) tests, then merge `rappels`.
- Notification **messages** are stored in French (titles are translated); full Arabic would require storing the language per notification.
- Low-stock notifications to patients/tutors not yet sent (only alerts).
- `ScheduleController::today` flag `can_mark_missed` means "can report as not taken" (kept for compatibility).
- `npm audit` vulnerabilities pending (network error during `npm audit fix`; never use `--force`).
- Production notes: `APP_DEBUG=false`, restrict CORS, HTTPS, scheduler must run 24/7. `config/app.php` timezone is `UTC`.
- UML/report: class diagram updated (PNG/SVG/JPEG); report must mention changes (activity_logs, schedule_times, interval_days, removed `périmètreAccès`, new statuses).

## Constraints to respect

- Beginner team: step-by-step, explain changes, give exact commands, wait for confirmation between important steps.
- Inspect files before modifying; never edit a migration that already ran (new migration, or `migrate:fresh` only when no real data).
- Healthcare: never present reminders/alerts as diagnoses; never suggest changing medication or dosage; neutral wording.
- Security: hashed passwords, backend authorization on every action, no sensitive data in URLs or API responses (`Hidden`, Resources), tokens only in headers.
