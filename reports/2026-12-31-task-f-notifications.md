# Task F Report: Event-Driven Push Notifications

**Date:** 2026-12-31

## Summary (for Daily Update)
Built the database-backed push notification queue (`DeviceToken`, `NotificationJob`) with atomic lease claiming, `dedupeKey` idempotency, exponential backoff with 5-attempt `dead` state, batching up to 100, `+15m` Expo receipt checks, dead token deactivation (`DeviceNotRegistered` / Web Push `404`/`410`), marketing daily caps and quiet hours (exempting order updates), real-time order dispatch, cart abandonment scheduling/cancellation, secret-protected `/api/jobs/process`, and GitHub Actions 5-minute external scheduler.

## What Was Built & Key Files
- **Models & Providers:** `backend/models/DeviceToken.js`, `backend/models/NotificationJob.js`, `backend/services/pushProvider.js`.
- **Queue, Events & Endpoints:** `backend/services/notificationService.js`, `backend/controllers/notificationController.js`, `backend/routes/notificationRoutes.js`, `backend/routes/jobRoutes.js`, `backend/routes/OrderRoutes.js` (`PATCH /order/:id/status`).
- **Frontend & Web Push:** `myntra/services/notifications.ts` (permission request, native & Web Push registration, token refresh, foreground/background/terminated deep-link handling, logout unbind), `myntra/public/sw.js`, `myntra/app/_layout.tsx`, `myntra/app/settings.tsx`.
- **Scheduler & Docs:** `.github/workflows/process-jobs.yml`, `docs/TESTING.md`.

## Decisions & Trade-offs
- Vercel Hobby cron only runs once daily, so `.github/workflows/process-jobs.yml` polls `/api/jobs/process` every ~5 minutes while real-time `order_update` jobs execute immediately after the request via `waitUntil`. Notification delivery timing for scheduled jobs is therefore approximate (~5 min granularity).

## Verification Results
- `cd backend && npm run lint`: **Pass** (0 errors).
- `cd backend && npm test -- __tests__/notifications.test.js`: **Pass** (5/5 tests: token register/unbind, concurrent worker lease uniqueness, 5-attempt dead-letter, `+15m` receipt check & dead token deactivation, cart abandonment cancellation, quiet hours & order exemption, `/api/jobs/process` secret guard).
- `cd myntra && npx tsc --noEmit && npm run lint && npm test`: **Pass** (0 errors, 12/12 tests).

## Known Limitations & Next Step
- Physical device remote push states (foreground/background/terminated) and live HTTPS Web Push are marked **untested** in `docs/TESTING.md` pending EAS dev build / VAPID credentials.
- **Next:** Seed script, Vercel configuration, `docs/FINAL_REPORT.md`, `README.md`, and Final Gate verification.
