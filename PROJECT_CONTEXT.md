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
- **Notifications:** Laravel built-in `notifications` table (database channel = the bell, the reference) + **Web Push** channel (extra, browser notifications). No email, no PWA/installable app (out of scope).
- **Web Push:** package `laravel-notification-channels/webpush` (VAPID keys in `Backend/.env`, public key also in `Frontend/.env` as `VITE_VAPID_PUBLIC_KEY`; private key never in the frontend or Git). Table `push_subscriptions` (package migration, polymorphic `subscribable`, unique `endpoint`); one row per browser, a user may have several. A subscription belongs to a **browser**: removed at logout, and removed from the browser when another user logs in (`POST /push-subscriptions/check`).
- **Push action buttons:** the service worker has no token, so buttons use **signed, expiring links** (`App\Services\PushActionLinks`, route `push.dose-answer`, middleware `signed`): one dose + one answer + one user, valid until the end of the dose's day. Permission re-checked at click time (`Gate::forUser`). Privacy (D6): patient push shows the medication; tutor/supervisor push shows only the patient's first name, no medication.
- **Dose answering rules in one place:** `App\Services\DoseAnswerService` (used by `DoseController::store` and `PushActionController`); the journal stores `details.source` = `app` or `push`.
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
- Web Push (step 3): `DoseReminderNotification` and `DoseNotAnsweredNotification` use `['database', WebPushChannel::class]` + `toWebPush()` (shared trait `App\Notifications\Concerns\BuildsDosePush`: same tag per dose, `requireInteraction`, TTL until end of day). Routes: `POST/DELETE /api/push-subscriptions`, `POST /api/push-subscriptions/check` (auth), `POST /api/push-actions/doses/{dose}/{status}/{user}` (signed, no token). Frontend: `public/sw.js`, `src/notificationsPush.js`, `src/BoutonNotificationsPush.jsx` ("Activer les notifications" at the top of the notification list, all roles); `BoutonDeconnexion.jsx` unsubscribes before logout. Tested end to end (patient reminder + buttons, closed tab, logout, tutor Ahmed with "Confirmer la prise", blocked permission).

## Backend ↔ frontend integration details

- Headers: `Accept: application/json`, `Authorization: Bearer <token>`. CORS restricted to the React dev origins (`config/cors.php`).
- Frontend sends `skipped` for "J'ai oublié"; `missed` is displayed "Sans réponse"; alert type `missed_dose` displayed "Prise non confirmée".
- `POST /api/doses` response includes `stock.needs_correction` → frontend shows a "stock insuffisant" message.
- Bell answering a dose dispatches `window` event `meditrack:dose-answered`; `TableauDeBord.jsx` listens and reloads immediately. `TableauDeBord` helpers: `estOuverte` (pending|missed), `aRegulariser` (time passed or missed).
- Translations: `src/langue.js` keyed by French text (fallback to French); hooks renamed `useLangue`, `useDonnees`.
- Service worker → open tabs: `postMessage` `meditrack:push-received` (bell reloads) and `meditrack:dose-answered` (bell + dashboard reload); listened in `ClocheNotifications.jsx`.
- `APP_URL` must include the `php artisan serve` port (`http://localhost:8000`): the signed push links are built from it.
- Dev setup: 3 terminals – `php artisan serve`, `npm run dev`, `php artisan schedule:work`. Restart `npm run dev` after editing `.env`. New machine: `composer install`, `npm install`, then add the 3 `VAPID_*` lines to `Backend/.env` (shared privately, not via Git) and `VITE_VAPID_PUBLIC_KEY` to `Frontend/.env`. Web Push testing: Chrome/Edge on `http://localhost:5173`, Windows notifications allowed for Chrome.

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
- Web Push: a browser subscribed by Fatima (tab closed without logout) kept showing her notifications during Ahmed's session → ownership check at space opening (`/push-subscriptions/check`), browser unsubscribed if it belongs to someone else.

## Current state

- Branch workflow: feature branch → PR into `main`. `corrections`, `tuteur-confirmation` and `rappels` (reminder engine + bell) are merged. Web Push (step 3) was developed on `aya_backend`, all tests passed; commit + PR into `main` pending.
- Features A and C–K of the project instructions are implemented; **B (managing tutor/supervisor links) is missing**.
- Lint: ESLint 0 errors. PHP files syntax-checked; manual end-to-end tests done for corrections, tutor confirmation, reminders, bell and Web Push.

## Remaining tasks / known issues

- **Next: Feature B – care relationship management** (no UI or routes yet; links only via seeder/Tinker): patient adds a tutor (by email), sets/changes the 4 permissions, revokes access; decide invitation vs direct link; decide who assigns supervisors (no admin role). Tables already exist → no new migration expected. Design to be approved before coding.
- Notification **messages** (bell and push) are stored/sent in French (titles in the bell are translated); full Arabic would require storing the language per notification.
- Web Push limits: no iPhone (would need an installable app, out of scope); delivered when the browser is running; if a session ends without "Se déconnecter", the subscription stays until the next logout, deactivation, or another user's login on that browser.
- Low-stock notifications to patients/tutors not yet sent (only alerts).
- `ScheduleController::today` flag `can_mark_missed` means "can report as not taken" (kept for compatibility).
- `npm audit` vulnerabilities pending (network error during `npm audit fix`; never use `--force`).
- Production notes: `APP_DEBUG=false`, restrict CORS, HTTPS, scheduler must run 24/7. `config/app.php` timezone is `UTC`.
- UML/report: class diagram updated (PNG/SVG/JPEG); report must mention changes (activity_logs, schedule_times, interval_days, removed `périmètreAccès`, new statuses, `push_subscriptions` and the Web Push flow).
- Phase 6: automated Laravel tests for key rules (dose answers, stock, permissions), full manual pass with the 4 accounts, accessibility review, demo scenario.

## Constraints to respect

- Beginner team: step-by-step, explain changes, give exact commands, wait for confirmation between important steps.
- Inspect files before modifying; never edit a migration that already ran (new migration, or `migrate:fresh` only when no real data).
- Healthcare: never present reminders/alerts as diagnoses; never suggest changing medication or dosage; neutral wording.
- Security: hashed passwords, backend authorization on every action, no sensitive data in URLs or API responses (`Hidden`, Resources), tokens only in headers.