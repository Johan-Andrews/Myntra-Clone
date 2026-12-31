# Myntra Clone — Production Full-Stack E-Commerce App

> Full-stack Expo (iOS / Android / Web) + Node.js / Express / MongoDB fashion commerce application featuring semantic multi-theme dark mode, cross-device recently viewed sync, concurrency-safe cart & transactional checkout, a sub-20ms hybrid recommendation engine, auditable transactions with streaming CSV/PDF exports, and serverless event-driven push notifications.

![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)
![Expo](https://img.shields.io/badge/Expo-SDK%2052-black)
![Node.js](https://img.shields.io/badge/Node.js-Express%205-green)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%208-brightgreen)
![Tests](https://img.shields.io/badge/Tests-38%20Passing-success)
![Lint](https://img.shields.io/badge/ESLint-0%20Errors-success)

---

## Live Demo & Screenshots

- **Live Demo:** `[Deploy on Vercel and add your URL here]`
- **Screenshots:** Add screenshots after running locally or deploying to Vercel:
  - `docs/assets/home-light.png` *(placeholder)*
  - `docs/assets/home-dark.png` *(placeholder)*
  - `docs/assets/bag-checkout.png` *(placeholder)*
  - `docs/assets/transactions-audit.png` *(placeholder)*

---

## Feature Highlights

1. **Theme & Dark Mode Architecture (Task A):** `ThemeRegistry` supporting `system | light | dark | plum` (add a new theme with 1 palette file + 1 registry entry), splash-screen guard against theme flash, custom ESLint `no-color-literals` rule outside `theme/`, WCAG AA 4.5:1 text / 3.0:1 UI contrast test suite, and `>=44×44` accessible touch targets.
2. **Hybrid Recently Viewed with Cross-Device Sync (Task B):** Instant AsyncStorage updates with background MongoDB sync using `$max: { viewedAt }`, server-time clamping, 20-item trimming, idempotent `POST /recently-viewed/merge` on login, offline queuing with NetInfo reconnect flush, and logout cache isolation.
3. **Concurrency-Safe Cart with Save for Later (Task C):** Active vs. Saved item states with unique `(userId, productId, size)` indexing, optimistic locking (`version` + `409 VERSION_CONFLICT`), `Idempotency-Key` protection on adds & checkouts, MongoDB multi-document transactions for stock decrement & order creation, integer paise calculations, price-change confirmation, and discontinued-item blocking.
4. **Scalable "You May Also Like" Engine (Task D):** Separate 50-item TTL `BrowsingHistory` (90 days), precomputed `popularityScore`, configurable `0.40 category + 0.25 co-wishlist + 0.20 recency + 0.15 popularity` scoring, 300-candidate cap, category diversity, cold-start fallbacks, and short-TTL user cache (`p95 = 17.96 ms` uncached on 1,200 products, `IXSCAN` verified).
5. **My Transactions with Audit & Export (Task E):** Server-side filtering & sorting whitelist, `_id` tie-broken cursor pagination, HMAC-SHA256 signed mock payment gateway webhooks with idempotent `WebhookEvent` + monotonic `AuditLog`, cursor-streamed CSV export (backpressure + formula-injection protection, verified on 10,050+ rows), and ownership-checked PDF receipts.
6. **Event-Driven Push Notifications (Task F):** Database-backed `NotificationJob` queue with atomic leases, `dedupeKey` uniqueness, 5-attempt exponential backoff + `dead` state, Expo Push batching (100) + `+15m` receipt verification, Web Push VAPID service worker, dead token deactivation, marketing caps & quiet hours (order updates exempt), deep linking, and serverless `/api/jobs/process` scheduler.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Mobile & Web UI** | Expo SDK 52, React Native 0.76, Expo Router 4, TypeScript 5.3, Lucide Icons |
| **Client State & Storage** | React Context, Axios (idempotent retries), AsyncStorage, SecureStore, NetInfo |
| **API Runtime** | Node.js, Express 5, Zod 4 validation, Helmet, CORS allowlist |
| **Database** | MongoDB / Mongoose 8 (Replica Set for multi-document ACID transactions) |
| **Documents & Push** | PDFKit (receipts), CSV Cursor Stream, `expo-server-sdk`, `web-push` (VAPID) |
| **Testing & Quality** | Jest, Supertest, `mongodb-memory-server` (WiredTiger ReplSet), ESLint |
| **Hosting & Cron** | Vercel Static Web + Serverless Functions (`bom1`), GitHub Actions scheduler |

---

## Architecture Diagrams

### System Architecture

```mermaid
flowchart LR
  Client["Expo App (iOS / Android / Web)"] -->|HTTPS + Bearer JWT| Vercel["Vercel Edge / Static Dist"]
  Vercel -->|"/api/*"| Fn["Vercel Serverless Express API (api/index.js)"]
  Fn --> Auth["JWT + Zod + MongoDB Rate Limiter"]
  Auth --> Services["Services Layer (Cart, Order, Recs, Tx, Push)"]
  Services --> Atlas[("MongoDB Atlas Replica Set")]
  Fn -->|"waitUntil + /api/jobs/process"| Push["Expo Push Service & Web Push VAPID"]
  GHA["GitHub Actions (*/5 min)"] -->|X-Jobs-Secret| Fn
```

### Concurrency-Safe Checkout Sequence

```mermaid
sequenceDiagram
  actor User
  participant App as Expo Checkout
  participant API as POST /bag/checkout
  participant DB as MongoDB Transaction

  User->>App: Tap Place Order (Idempotency-Key)
  App->>API: Checkout request + Idempotency-Key
  API->>DB: Claim IdempotencyKey (unique userId+scope+key)
  API->>DB: Start session.withTransaction
  DB->>DB: Load active Bag items only
  DB->>DB: Verify active status, stock, and price match
  DB->>DB: Conditional $inc stock (-qty where stock >= qty)
  DB->>DB: Create Order + Transaction + AuditLog
  DB->>DB: Delete active Bag items (keep saved items)
  DB-->>API: Commit transaction
  API-->>App: 201 Created { order, transaction }
```

### Event-Driven Notification Queue

```mermaid
flowchart TD
  Event["Order Update / Cart Activity"] --> Enqueue["Upsert NotificationJob (unique dedupeKey)"]
  Enqueue --> Trigger["waitUntil (real-time) or /api/jobs/process (5-min cron)"]
  Trigger --> Claim["Atomic findOneAndUpdate lease (lockedUntil)"]
  Claim --> Guard{"Marketing? Check quiet hours & daily cap"}
  Guard -->|Deferred| Reschedule["Set nextAttemptAt = active window"]
  Guard -->|Allowed / Exempt| Send["Batch send (Expo <=100 / Web Push VAPID)"]
  Send -->|Success + Ticket| Receipt["Enqueue receipt_check (+15 min)"]
  Send -->|Error < 5 attempts| Backoff["Exponential backoff + jitter"]
  Send -->|Error >= 5 attempts| Dead["Mark status = dead"]
  Receipt -->|DeviceNotRegistered / 410| Deactivate["Deactivate DeviceToken"]
```

---

## Folder Structure

```text
myntra-clone/
├── api/
│   └── index.js                      # Vercel serverless Express entry
├── backend/
│   ├── __tests__/                    # Jest + Supertest + MongoMemoryReplSet suites
│   ├── config/                       # Env config, cached DB connection, rec weights
│   ├── controllers/                  # HTTP request/response handlers
│   ├── middleware/                   # JWT auth, Zod validate, errorHandler, rateLimit
│   ├── models/                       # Mongoose schemas & compound/TTL indexes
│   ├── routes/                       # Express routers mounted at / and /api
│   ├── scripts/                      # seed.js (10k+ tx) & benchmark-recommendations.js
│   ├── services/                     # Business logic layer
│   ├── utils/                        # AppError helpers
│   ├── app.js                        # Express app factory
│   └── server.js                     # Local Node server entry
├── docs/
│   ├── AUDIT.md                      # Phase 0 discovery & baseline
│   ├── RECOMMENDATIONS.md            # Recommendation algorithm & benchmark report
│   ├── TESTING.md                    # Test & device verification matrix
│   └── FINAL_REPORT.md               # Traceability table
├── myntra/
│   ├── __tests__/                    # Theme contrast & recently viewed frontend tests
│   ├── app/                          # Expo Router screens ((tabs), (auth), product, checkout, orders, payments, settings)
│   ├── components/                   # Reusable UI, StateView, RecentlyViewedStrip, RecommendationsSection
│   ├── context/                      # AuthContext with lifecycle hooks
│   ├── eslint-rules/                 # Custom no-color-literals rule
│   ├── hooks/                        # Network status & theme helpers
│   ├── public/sw.js                  # Web Push service worker
│   ├── services/                     # API client, recentlyViewed sync, push notifications
│   ├── theme/                        # Tokens, palettes (light, dark, plum), ThemeRegistry, ThemeContext
│   └── utils/                        # Cross-platform SecureStore / AsyncStorage wrapper
├── reports/                          # Per-task progress & verification reports
├── .github/workflows/                # 5-minute external scheduler for /api/jobs/process
├── .env.example                      # Documented environment variables
├── package.json                      # Root scripts (lint, typecheck, test, seed, benchmark)
└── vercel.json                       # Static Expo web + Serverless API + SPA rewrites
```

---

## Setup, Seeding, Running & Testing

### 1. Install Dependencies

```bash
npm --prefix backend install
npm --prefix myntra install
```

### 2. Configure Environment Variables

Copy `.env.example` into `backend/.env` and `myntra/.env` and fill in your values (see `.env.example` for descriptions of every variable: `MONGO_URI`, `JWT_SECRET`, `CORS_ORIGINS`, `PAYMENT_WEBHOOK_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `JOBS_CRON_SECRET`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_VAPID_PUBLIC_KEY`).

### 3. Seed Realistic Data (Including 10,050 Transactions)

```bash
# With MONGO_URI configured in backend/.env:
npm run seed

# Or verify seeding locally using an in-memory replica set:
node backend/scripts/seed.js --memory
```

Demo credentials created by seed: `demo@myntra.local` / `DemoPass123!`.

### 4. Run Locally

```bash
# Terminal 1: Start Express API (default port 5000)
npm --prefix backend run dev

# Terminal 2: Start Expo Web / Metro
npm --prefix myntra start
```

### 5. Lint, Typecheck, Tests & Benchmarks

```bash
npm run lint
npm run typecheck
npm test
npm run benchmark:recommendations
```

---

## API Reference

| Method & Path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/user/signup` | Public | Register account, return `{ user, token }` |
| `POST /api/user/login` | Public | Authenticate user, return `{ user, token }` |
| `GET /api/user/me` | Bearer | Return authenticated user profile |
| `GET /api/category` | Optional | List active categories with populated products |
| `GET /api/product` / `GET /api/product/:id` | Optional | List or inspect active products |
| `GET /api/recently-viewed` | Bearer | Fetch up to 20 newest available recently viewed items |
| `POST /api/recently-viewed` | Bearer | Upsert view with `$max: { viewedAt }` & server-time clamp |
| `POST /api/recently-viewed/merge` | Bearer | Idempotent guest-to-user union merge (max 20) |
| `GET /api/bag` | Bearer | Active items, saved items, blocking checks & paise summary |
| `POST /api/bag` | Bearer + `Idempotency-Key` | Idempotent add to active bag |
| `PATCH /api/bag/:itemid/quantity` | Bearer | Optimistic-lock quantity update (`version`, `409` on conflict) |
| `PATCH /api/bag/:itemid/save` | Bearer | Move active item to Saved for Later (`version`) |
| `PATCH /api/bag/:itemid/move-to-cart` | Bearer | Move saved item back to active bag (`version`) |
| `DELETE /api/bag/:itemid` | Bearer | Remove bag/saved item |
| `POST /api/bag/validate` | Bearer | Check stock, availability, and price changes |
| `POST /api/bag/checkout` / `POST /api/order/create` | Bearer + `Idempotency-Key` | ACID transaction checkout, stock decrement, order & transaction |
| `GET /api/order/user` | Bearer | List authenticated user's orders |
| `PATCH /api/order/:id/status` | Bearer | Update order status and enqueue real-time push notification |
| `GET /api/wishlist` / `POST /api/wishlist` / `DELETE /api/wishlist/:itemid` | Bearer | Manage user wishlist |
| `GET /api/recommendations` | Optional | Hybrid "You May Also Like" feed (`?productId=&limit=`) |
| `GET /api/transactions` | Bearer | Cursor-paginated transactions with server filters & sort |
| `GET /api/transactions/export.csv` | Bearer | Cursor-streamed CSV with formula-injection protection |
| `GET /api/transactions/:id/audit` | Bearer | Append-only audit log for owned transaction |
| `GET /api/transactions/:id/receipt.pdf` | Bearer / `dlToken` | Server-generated PDF receipt for owned transaction |
| `POST /api/transactions/webhook` | `X-Payment-Signature` | Signed mock webhook with `WebhookEvent` deduplication |
| `POST /api/notifications/tokens` / `unbind` | Bearer | Register/refresh or deactivate native/Web Push token |
| `POST /api/jobs/process` | `X-Jobs-Secret` | Process due notification & receipt-check jobs |

---

## Design Decisions

- **Concurrency & Idempotency:** Cart mutations enforce `{ _id, userId, version }` optimistic locks returning `409 VERSION_CONFLICT` with the latest item. Cart adds and checkouts use `IdempotencyKey` (`userId + scope + key`) to prevent duplicate increments or orders on double-taps/retries. Checkout executes in a MongoDB replica-set transaction with conditional `{ stock: { $gte: quantity } }`.
- **Indexing & Pagination:** Compound indexes align with real queries (`{ category: 1, isActive: 1, popularityScore: -1 }`, `{ userId: 1, createdAt: -1, _id: -1 }`, `{ userId: 1, status: 1, createdAt: -1, _id: -1 }`). Transaction lists use base64url cursor pagination with `_id` tie-breaking instead of offset `skip()`.
- **Recommendation Performance:** Bounded 5-query execution independent of output size, precomputed `popularityScore`, 300-candidate cap, and 60s per-user TTL cache (`p95 = 17.96 ms` uncached). See `docs/RECOMMENDATIONS.md`.

---

## Vercel Deployment Steps

1. Create a **MongoDB Atlas** cluster (M0+ replica set in `ap-south-1` Mumbai) and obtain `MONGO_URI`.
2. Generate secrets (`JWT_SECRET`, `PAYMENT_WEBHOOK_SECRET`, `JOBS_CRON_SECRET`) and VAPID keys (`npx web-push generate-vapid-keys`).
3. Import the repository into **Vercel** (`vercel.json` is preconfigured for `myntra/dist` static export + `api/index.js` serverless functions in `bom1`).
4. Set all variables from `.env.example` in Vercel Project Settings (`EXPO_PUBLIC_API_URL=https://<your-app>.vercel.app/api`).
5. Add `APP_URL` and `JOBS_CRON_SECRET` to GitHub Repository Secrets so `.github/workflows/process-jobs.yml` runs every ~5 minutes.
6. Run `npm run seed` against your Atlas cluster and verify all 6 features on the preview URL before promoting to production.

---

## Known Limitations & Future Work

- **Payment Gateway:** Currently uses a clearly labelled HMAC-SHA256 signed mock gateway (`paymentGatewayMock.js`) with UI demo options; swap in Razorpay/Stripe credentials for live settlement.
- **Native Push Device Testing:** Remote push notifications require an EAS development build on a physical device (`docs/TESTING.md`); Expo Go does not support remote push on SDK 53+.
- **Shared Cache:** Recommendation caching is per serverless instance; connecting Upstash Redis will share cached feeds across warm lambdas.

---

## Author & Internship Acknowledgement

Built as part of the **Elevance Skills** Full-Stack Engineering Internship assignment on top of the Myntra Clone repository.
