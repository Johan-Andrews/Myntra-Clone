# Agent Instructions: Myntra Clone Internship Features

## 0. Role and mission

You are a senior full-stack engineer working inside an existing Myntra clone repository. Implement six features as additions to the current project, to production quality, deployable on Vercel. The work is evaluated with the ElevanceSkills Rubric and can be submitted **only once**, so correctness and evidence matter more than speed.

## 1. Non-negotiable rules

1. **Extend, don't rewrite.** Keep existing features, routes, navigation and styling behaviour working.
2. **Inspect before editing.** Never assume the stack. Read the code first.
3. **One task at a time**, in the order in section 4. After each, run the checks, commit, report, and wait for my approval.
4. **No fake completion.** No stubs, hardcoded demo responses, `TODO`s or silently skipped requirements. If something can't be done, say so and explain why.
5. **No secrets in git.** Use environment variables and keep `.env.example` current.
6. **Server is the authority** for user identity, price, stock, totals and payment status. Never trust the client for these.
7. **Every API route** has authentication, authorisation (a user sees only their own data), input validation and a consistent error shape: `{ "error": { "code": "", "message": "" } }`.
8. **Ask me** before adding a paid service, running a destructive migration or changing the authentication system.
9. **Write original code** that follows the repository's conventions. Comment on *why*, not *what*.
10. **Report only what you verified.** Never claim a test passed, or a benchmark number, without running it.

## 2. Phase 0: Discovery (no code changes)

Produce `docs/AUDIT.md` covering:

- Frontend (Expo / React Native Web / other), backend, database, auth method, state management, versions.
- Folder map, existing models, API routes, cart, wishlist, order and payment flows.
- How the app currently runs, builds and deploys.
- Existing bugs or security problems that block these tasks.
- For each task: files to change, files to add, risks, and a test plan.

Run the project and record the baseline result. **Stop and show me the plan.**

The sections below assume Expo, Node.js and MongoDB. If the repository differs, keep the same behaviour and adapt the implementation.

## 3. Shared foundations

- Layering: `routes → controllers → services → models`. Business logic lives in services.
- One API client in the app, with auth header, timeout and retry for idempotent requests only.
- Schema validation on all inputs (for example, Zod).
- Every list screen has loading, empty, error and offline states.
- Database connection is cached and reused across serverless invocations.
- Add `npm run lint`, `npm test` and a seed script with realistic data, including 10,000+ transactions for a test user.
- Git: branch `feature/<task>`, Conventional Commits, small commits. Merge to `main` only after checks pass.

## 4. Tasks, in order

### Task A: Theme and Dark Mode Architecture (first, so later UI uses it)

**Build**
- `theme/tokens` (spacing, typography, radius), `theme/palettes` (light, dark) with semantic names such as `background`, `surface`, `textPrimary`, `primary`, `danger`.
- A `ThemeRegistry` so a new theme is added by adding one file and one registry entry.
- `ThemeProvider` and `useTheme()`. Preference is `system | light | dark | <custom>`.
- Default to `system` on first launch using the device appearance, and react to system changes while in that mode.
- Persist the choice with AsyncStorage. Keep the splash screen until it loads, to avoid a theme flash.
- A theme switcher in Profile or Settings.
- Migrate **all** screens and components, including navigation headers, tab bar, status bar, modals and inputs.

**Done when**
- A search finds no colour literals outside `theme/`, and an ESLint rule prevents new ones.
- An automated test checks every palette meets WCAG AA (4.5:1 body text, 3:1 large text and UI elements).
- Touch targets are at least 44×44 and controls have accessibility labels.
- A third sample theme works without editing any component.

### Task B: Hybrid Recently Viewed with Cross-Device Sync

**Data**
- `RecentlyViewed { userId, productId, viewedAt }`, unique index `(userId, productId)`, index `(userId, viewedAt -1)`.
- Local: AsyncStorage list for guests and as a per-user cache.

**Behaviour**
- On product view: update local immediately, then sync in the background.
- Server upserts with `$max: { viewedAt }`, so an older or delayed event never overwrites a newer one.
- Trim to the newest 20 per user after writes.
- `POST /recently-viewed/merge` on login: union by `productId`, keep the latest timestamp, sort descending, take 20. It must be idempotent.
- Clear the guest list only after the server confirms the merge.
- Offline views are queued and flushed on reconnect.
- Refetch on app focus and screen focus so other devices converge.
- Clamp future timestamps to server time.
- Clear the user cache on logout so it can't leak to the next account.
- Hide unavailable products.

**Tests:** duplicates, 21st item, merge twice, out-of-order events, two devices writing concurrently, offline then online.

### Task C: Concurrency-Safe Cart with Save for Later

**Data**
- `CartItem { userId, productId, variant/size, quantity, state: "active"|"saved", priceAtAdd, version }`.
- Unique index `(userId, productId, variant)`, so an item is never both active and saved.

**Behaviour**
- Endpoints: get, add, change quantity, remove, move to saved, move to cart, validate, checkout.
- **Optimistic locking:** every change sends `version`; update with a `{ _id, version }` filter and `$inc: { version: 1 }`. On a stale version return `409` with the latest item; the client refreshes and tells the user.
- Add-to-cart requires an `Idempotency-Key` so retries don't double the quantity.
- **Checkout uses a database transaction:** recheck price, availability and stock; decrement stock conditionally (`stock >= quantity`); create the order; remove only the purchased active items. Any failure rolls back everything.
- Payment failure must release or restore reserved stock. Document the chosen approach.
- Price change: show old and new price and require confirmation before payment.
- Out of stock or discontinued: keep the row visible with a clear label, block checkout for it, offer remove or save.
- Totals are computed on the server from **active items only**, using integer paise.
- Sync on focus and after every mutation. Optimistic UI rolls back on error.

**Tests:** parallel updates to one item, parallel adds, two buyers for the last unit, double-tapped checkout, price change, discontinued product.

### Task D: Scalable "You May Also Like" Engine

**Data**
- `BrowsingHistory { userId, productId, category, viewedAt, expiresAt }`, unique `(userId, productId)`, index `(userId, viewedAt -1)`, TTL index on `expiresAt` (90 days, configurable).
- Keep at most 50 unique views per user. This is separate from the 20-item Recently Viewed list.
- Index products on `(category, isActive, popularityScore -1)`; index wishlist on `userId` and `productId`.
- `popularityScore` is precomputed from views, wishlists and purchases, never calculated per request.

**Algorithm**
- Candidates come from the user's top categories, co-wishlisted products (bounded sample) and popular products.
- Score = `0.40 category + 0.25 wishlist overlap + 0.20 recency-weighted history + 0.15 popularity`, weights in one config file.
- Exclude the current product, cart items, inactive and out-of-stock products. Deduplicate and limit diversity so one category can't fill the list.
- **Cold start:** guest or new user gets same-category products when on a product page, otherwise popular products.

**Performance**
- A fixed number of database queries, independent of result count. Use `$in`, aggregation and projections. No N+1.
- Cap the candidate pool (for example 300). Short TTL cache per user, invalidated on wishlist or cart changes.
- Target p95 under 200 ms under normal load. Write `scripts/benchmark-recommendations` and record p50/p95, dataset size and environment, for cached and uncached requests.
- Save `explain()` output showing index use.

**Document** in `docs/RECOMMENDATIONS.md`: design choices, rejected alternatives, time and space complexity, cold start, scaling path.

### Task E: My Transactions with Audit and Export

**Data**
- `Transaction { userId, orderId, gatewayPaymentId, invoiceNumber, mode, amountPaise, status, createdAt }`, unique on `gatewayPaymentId` and `invoiceNumber`.
- `WebhookEvent { eventId (unique), type, processedAt }`.
- `AuditLog { transactionId, event, fromStatus, toStatus, actor, timestamp, metadata }`, append-only.
- Indexes matching real filters, e.g. `(userId, createdAt -1, _id -1)`, `(userId, status, createdAt -1)`, `(userId, mode, createdAt -1)`.

**Behaviour**
- Server-side filtering (status, mode, date range, amount), sorting (date, amount; whitelist) and **cursor pagination** with `_id` tie-breaker.
- Webhook: verify the signature on the raw body, insert `eventId` first, and apply event and audit entry in one transaction. Duplicates return `200` with no effect. Out-of-order events can't move a status backwards.
- Use the existing gateway in test mode. If there is none, propose Razorpay test mode or a clearly labelled signed mock, and ask me.
- Audit creation, success, failure and refund.
- **CSV:** stream from a database cursor with backpressure, same filters as the list, correct escaping and protection against formula injection. Never load all rows into memory. Verify with 10,000+ rows within the function time limit.
- **PDF receipt:** generated on the server, ownership checked, with unique invoice number, timestamps, items, amount, mode and status.
- UI: virtualised list, filter controls, pagination, downloads that work on web and mobile.

**Tests:** same webhook 5 times in parallel, bad signature, filter and sort combinations, another user's receipt is refused.

### Task F: Event-Driven Push Notifications

**Data**
- `DeviceToken { userId, token (unique), platform, lastSeenAt, active }`.
- `NotificationJob { userId, type, payload, runAt, status, attempts, nextAttemptAt, lockedUntil, dedupeKey (unique), ticketId }`.

**Behaviour**
- Ask permission at a sensible moment, register the token after login, refresh it when it changes, unbind it on logout.
- Native uses `expo-notifications` and the Expo Push Service. Web uses a service worker with Web Push (VAPID). Degrade gracefully if unsupported or denied.
- Events: order status changes (real time) and cart abandonment (scheduled, cancelled if the user checks out or empties the cart).
- **Queue:** database-backed. Workers claim jobs atomically with a lease, so two runs never send the same job. Exponential backoff with jitter, maximum 5 attempts, then `dead`. Provide at-least-once delivery with dedupe keys.
- Send in batches of up to 100. Check push receipts about 15 minutes later. Deactivate tokens on `DeviceNotRegistered` (web: HTTP 404 or 410).
- Rate limit per user (configurable, e.g. 3 marketing per day), with quiet hours. Order updates are exempt from the marketing cap.
- Handle foreground, background and terminated states, including tapping a notification to deep link to the right screen.

**Vercel constraints**
- Do not use in-memory timers, `setInterval` or a long-running worker.
- Process real-time jobs right after the request that creates them (`waitUntil`).
- Expose a secret-protected `/api/jobs/process` endpoint. Vercel Hobby cron runs only once a day, so trigger it every few minutes from an external scheduler (GitHub Actions schedule, Upstash QStash or similar), with daily Vercel cron as a safety net. Document that timing is approximate.

**Testing:** remote push needs a development build on a device or emulator, not Expo Go (SDK 53+). Record results for each app state in `docs/TESTING.md`. Mark anything you couldn't test as **untested**.

## 5. Deployment (Vercel)

- Web app: static Expo web export. API: Vercel Functions. Configure `vercel.json`, including SPA rewrites that don't swallow `/api`.
- Use MongoDB Atlas (transactions need a replica set). Place functions in a region near the database, such as Mumbai.
- Restrict CORS to known origins. Add security headers and rate limiting backed by shared storage, not memory.
- List every environment variable in `.env.example` with a short description.
- Verify on the preview deployment before production. Run a smoke test of all six features on the live URL.

## 6. Reports

After each task create `reports/YYYY-MM-DD-task-name.md`:

- Summary (3 to 5 lines I can paste into "Log today's update")
- What was built, key files, decisions and trade-offs
- Tests run with actual results
- Known limitations and next step

Use the real date the work was done. Never backdate or invent work.

At the end create `docs/FINAL_REPORT.md` with a traceability table: **requirement → implementation file → test → evidence → status (Pass / Partial / Fail)**.

## 7. README.md

Create an attractive, accurate README with:

1. Title banner, one-line pitch and badges that reflect real status
2. Live demo link and screenshots or GIFs (light and dark), stored in `docs/assets/`
3. Feature highlights for the six tasks
4. Tech stack table
5. Mermaid diagrams: architecture, checkout sequence, notification queue
6. Folder structure
7. Setup, environment variables, seeding, running, testing
8. API reference table
9. Design decisions: concurrency, idempotency, indexing, recommendation performance
10. Vercel deployment steps
11. Known limitations and future work
12. Author and internship acknowledgement

Test every command and link. Leave clearly marked placeholders only for things I must supply, such as screenshots.

## 8. Final gate (before I submit)

- [ ] Fresh clone installs, builds and runs by following the README
- [ ] Lint and all tests pass
- [ ] Every requirement is **Pass** in the traceability table
- [ ] No secrets in the repository or its history
- [ ] Existing features still work
- [ ] Live site works on desktop and mobile, in light and dark
- [ ] No console errors
- [ ] Reports and README are complete and truthful

Report anything unchecked. Do not declare the project complete while items are open.

---

## Appendix: Things only the human can do

The agent should ask for these when needed, with step-by-step guidance:

- MongoDB Atlas cluster and connection string
- Vercel project linked to the repository, plus environment variables
- Payment gateway test keys and webhook URL
- Expo/EAS account, Firebase FCM credentials (Android), Apple credentials (iOS, if tested)
- VAPID keys for web push and a scheduler secret
- Screenshots, device testing, and posting daily updates on the dashboard
