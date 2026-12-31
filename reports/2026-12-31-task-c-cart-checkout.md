# Task C Report: Concurrency-Safe Cart with Save for Later

**Date:** 2026-12-31

## Summary (for Daily Update)
Implemented concurrency-safe cart and transactional checkout with `state: "active" | "saved"`, unique `(userId, productId, size)` indexing, optimistic locking (`version` + `409 VERSION_CONFLICT` with latest item), `Idempotency-Key` deduplication on adds and checkouts, server-side integer paise totals over active items only, MongoDB multi-document transaction stock reservation/rollback, and full Save for Later + price-change confirmation UI in `bag.tsx` and `checkout.tsx`.

## What Was Built & Key Files
- **Models:** `backend/models/Bag.js` (state, `priceAtAddPaise`, `version`, unique `(userId, productId, size)`), `backend/models/IdempotencyKey.js` (24h TTL), `backend/models/Order.js` (paise totals, `paymentStatus`).
- **Services & Routes:** `backend/services/cartService.js`, `backend/services/orderService.js`, `backend/controllers/cartController.js`, `backend/controllers/orderController.js`, `backend/routes/Bagroutes.js`, `backend/routes/OrderRoutes.js`.
- **Frontend:** `myntra/app/(tabs)/bag.tsx` (optimistic UI with rollback, Save for Later / Move to Bag, discontinued & out-of-stock blocking badges, conflict auto-refresh), `myntra/app/checkout.tsx` (`/bag/validate`, price-change confirmation prompt, idempotent checkout key, payment options).

## Decisions & Trade-offs
- **Payment failure stock restoration:** Stock decrement (`stock >= quantity`) and payment confirmation run inside a single MongoDB replica-set transaction (`session.withTransaction`). Any payment failure aborts the transaction atomically, restoring reserved stock and leaving active cart items intact without stale locks.
- **Integer paise:** All line totals, shipping (`₹99` below `₹999`, free above), 5% tax, and grand totals are computed in integer paise on the server.

## Verification Results
- `cd backend && npm run lint`: **Pass** (0 errors).
- `cd backend && npm test`: **Pass** (2 suites, 14/14 tests — Task C covers parallel adds, parallel updates `409`, 2 buyers for last unit, double-tap checkout, price change confirmation, discontinued blocking, saved item preservation, and payment failure stock rollback).
- `cd myntra && npx tsc --noEmit && npm run lint`: **Pass** (0 errors).

## Known Limitations & Next Step
- Multi-document transactions require a MongoDB replica set (Atlas M0+ or `MongoMemoryReplSet` in tests).
- **Next:** Task D — Scalable "You May Also Like" Recommendation Engine.
