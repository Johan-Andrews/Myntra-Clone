# Task B Report: Hybrid Recently Viewed with Cross-Device Sync

**Date:** 2026-12-31

## Summary (for Daily Update)
Implemented hybrid Recently Viewed sync across AsyncStorage and MongoDB with `$max: { viewedAt }` upserts, server-time clamping, automatic 20-item trimming, idempotent `POST /recently-viewed/merge` on login, offline queuing with NetInfo reconnect flush, app/screen-focus convergence, logout cache clearing, and filtering of unavailable products.

## What Was Built & Key Files
- **Backend:**
  - `backend/models/RecentlyViewed.js` — unique `(userId, productId)` and `(userId, viewedAt -1)` indexes.
  - `backend/services/recentlyViewedService.js`, `backend/controllers/recentlyViewedController.js`, `backend/routes/recentlyViewedRoutes.js` — `GET /recently-viewed`, `POST /recently-viewed`, `POST /recently-viewed/merge`, timestamp clamping, `$max` upsert with concurrent insert race handling, 20-item trim, unavailable product filtering.
- **Frontend:**
  - `myntra/services/recentlyViewed.ts` — guest & per-user AsyncStorage caches, offline queue, reconnect flush, guest merge clearing guest storage only after server confirmation, logout cache wipe via auth lifecycle hook.
  - `myntra/components/RecentlyViewedStrip.tsx` — horizontal strip on Home with screen-focus (`useFocusEffect`), app-focus (`AppState`), and `NetInfo` convergence.
  - `myntra/app/product/[id].tsx` & `myntra/app/(tabs)/index.tsx` — records views and renders the strip.

## Verification Results
- `cd backend && npm test -- __tests__/recentlyViewed.test.js`: **Pass** (8/8 tests: auth guard, deduplication, 21st item trim, out-of-order `$max`, future timestamp clamping, idempotent merge, concurrent two-device writes, inactive product hiding).
- `cd myntra && npx tsc --noEmit`: **Pass** (0 errors).
- `cd myntra && npm run lint`: **Pass** (0 errors).
- `cd myntra && npm test`: **Pass** (3 suites, 12/12 tests — includes offline queue/flush, guest merge safety, and logout cache clear in `__tests__/recentlyViewed.test.ts`).

## Known Limitations & Next Step
- Multi-device end-to-end testing on two physical devices is replaced by concurrent API tests in Jest/Supertest.
- **Next:** Task C — Concurrency-Safe Cart with Save for Later.
