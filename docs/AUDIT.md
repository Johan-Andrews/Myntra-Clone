# Phase 0 Audit & Implementation Plan

## 1. Current Architecture & Versions

### Frontend (`myntra/`)
- **Framework:** Expo `~52.0.46`, React Native `0.76.9`, React `18.3.1`, Expo Router `~4.0.20` (file-based routing, static web export configured in `app.json`).
- **Language:** TypeScript `^5.3.3` (`strict: true`, currently `"jsx": "react"` in `tsconfig.json`).
- **Navigation:** `@react-navigation/native` `^7.0.14`, `@react-navigation/bottom-tabs` `^7.2.0`.
- **State Management:** React Context (`AuthContext`) + component-local `useState`/`useEffect`.
- **Storage:** `expo-secure-store` `~14.0.1` (`utils/storage.ts`, no web fallback).
- **HTTP Client:** `axios` `^1.9.0` called directly inside components with hardcoded production URL `https://myntra-clone-xj36.onrender.com`.
- **UI & Icons:** `lucide-react-native` `^0.492.0`, `@expo/vector-icons` `^14.0.2`, inline `StyleSheet.create` with hardcoded hex colors (`#fff`, `#3e3e3e`, `#ff3f6c`, `#f5f5f5`, `#666`).

### Backend (`backend/`)
- **Runtime:** Node.js (`v26.13.0` in local env), Express `^5.1.0` (CommonJS).
- **Database:** MongoDB via Mongoose `^8.13.2`.
- **Auth / Crypto:** `bcryptjs` `^3.0.2`, `jsonwebtoken` `^9.0.2` (installed, unused).
- **Config / CORS:** `dotenv` `^16.5.0`, `cors` `^2.8.5` (`origin: '*'`).
- **Layering:** None — route files directly call Mongoose models; no `controllers/` or `services/` layer.

---

## 2. Folder Map & Existing Flows

### Folder Map
- `backend/server.js` — Express entrypoint, mounts `/user`, `/category`, `/product`, `/bag`, `/wishlist`, `/Order`.
- `backend/models/` — `User.js`, `Category.js`, `Product.js`, `Bag.js`, `Wishlist.js`, `Order.js`.
- `backend/routes/` — `Userroutes.js`, `Categoryroutes.js`, `Productroutes.js`, `Bagroutes.js`, `Wishlistroutes.js`, `OrderRoutes.js`.
- `backend/product.json`, `backend/category.json` — sample JSON data.
- `myntra/app/` — `_layout.tsx`, `+not-found.tsx`, `(auth)/login.tsx`, `(auth)/signup.tsx`, `(tabs)/index.tsx`, `(tabs)/categories.tsx`, `(tabs)/wishlist.tsx`, `(tabs)/bag.tsx`, `(tabs)/profile.tsx`, `product/[id].tsx`, `checkout.tsx`, `orders.tsx`.
- `myntra/context/AuthContext.tsx` — login/signup/logout state.
- `myntra/utils/storage.ts` — `SecureStore` wrapper.
- `myntra/constants/Colors.ts`, `myntra/hooks/useThemeColor.ts`, `myntra/components/ThemedText.tsx`, `ThemedView.tsx` — unused by most app screens.

### Existing Flows
- **Auth:** `POST /user/signup` and `POST /user/login` verify bcrypt password and return `{ user: userData }` with no JWT token or middleware.
- **Catalog:** `GET /category`, `GET /product`, `GET /product/:id`.
- **Wishlist:** `POST /wishlist`, `GET /wishlist/:userid`, `DELETE /wishlist/:itemid`.
- **Cart (Bag):** `POST /bag`, `GET /bag/:userid`, `DELETE /bag/:itemid`. Quantity `+`/`-` buttons in `bag.tsx` have no `onPress` handlers.
- **Orders & Checkout:** `POST /order/create/:userId` reads `Bag`, creates `Order` (with bugs), deletes all `Bag` items; `GET /order/user/:userid` lists orders. `checkout.tsx` sends hardcoded address and `"Card"` payment method.

---

## 3. Baseline Run Results

1. **Dependencies:** Neither `backend/node_modules` nor `myntra/node_modules` existed in the repo; installed baseline packages first.
2. **Frontend TypeScript (`cd myntra && npx tsc --noEmit`):** **Failed (exit code 2)** — 17 `TS2686: 'React' refers to a UMD global` errors because `tsconfig.json` has `"jsx": "react"` instead of `"react-jsx"`.
3. **Frontend Lint (`cd myntra && npx expo lint`):** **Failed (exit code 1)** — no ESLint config or `eslint` package installed.
4. **Frontend Tests (`cd myntra && npx jest --watchAll=false`):** **Passed (exit code 0)** — 1 suite (`ThemedText-test.tsx`), 1 snapshot test passed.
5. **Backend Syntax (`cd backend && node -c server.js`):** **Passed (exit code 0)**.
6. **Backend Tests (`cd backend && npm test`):** **Failed (exit code 1)** — `Error: no test specified`.
7. **Database / Env:** No `backend/.env` or local `mongod` installed.

---

## 4. Existing Bugs & Security Problems Blocking Tasks

1. **Zero Authentication / Authorisation:** Routes accept `:userid` or `req.body.userId` with no JWT verification or ownership check; any caller can read/modify/delete any user's bag, wishlist, or orders.
2. **No Input Validation or Standard Error Shape:** Routes pass `req.body` directly into Mongoose models and return inconsistent `{ message }` errors.
3. **`OrderRoutes.js` Data Bugs:**
   - Assigns `item: orderitem` instead of `items: orderitem` (so `order.items` is saved empty!).
   - Computes total as `sum + item.price + item.quantity` instead of `item.price * item.quantity`.
   - No stock tracking or transaction, and deletes the entire bag without checking active vs saved or price changes.
   - Express mounts `/Order` (capital O) while frontend calls `/order/...` (works only because Express routing is case-insensitive by default, should support `/order` cleanly).
4. **`AuthContext.tsx` Bugs:**
   - Hardcoded `https://myntra-clone-xj36.onrender.com` URL instead of configurable API base URL.
   - Sets `name: data.name` (undefined) instead of `data.fullName`, causing blank user name in Profile.
5. **`utils/storage.ts` Web Crash:** Calls `SecureStore.getItemAsync` unconditionally, which fails on Expo Web.
6. **`signup.tsx` Double Navigation:** Calls `router.replace("/(tabs)")` outside the `try/catch`, navigating even if signup fails.
7. **`product/[id].tsx` & `orders.tsx` Bugs:**
   - `product/[id].tsx` `useEffect` has empty dependency array `[]` instead of `[id]`, and `startAutoScroll` captures stale `currentImageIndex`.
   - `orders.tsx` passes `item.productId.images` (array) as `uri` instead of `item.productId.images[0]`, and `useEffect` misses `[user]`.
8. **CORS & Security:** `cors({ origin: '*' })` with `credentials: true`, no security headers, no rate limiting, no DB connection caching for Vercel serverless.

---

## 5. Per-Task Plan

### Shared Foundations
- **Add:** `backend/config/db.js` (cached serverless connection), `backend/config/env.js`, `backend/middleware/auth.js` (JWT), `backend/middleware/validate.js` (Zod), `backend/middleware/errorHandler.js` (`{ error: { code, message } }`), `backend/middleware/rateLimit.js` (MongoDB-backed rate limiter), `backend/scripts/seed.js` (realistic catalog + 10,000+ transactions for benchmark user), `myntra/services/api.ts` (single API client with Bearer token, timeout, idempotent retries), `myntra/components/StateView.tsx` (loading/empty/error/offline states).
- **Change:** `backend/server.js`, `backend/routes/Userroutes.js`, `myntra/context/AuthContext.tsx`, `myntra/utils/storage.ts`, `myntra/tsconfig.json`.

### Task A: Theme and Dark Mode Architecture
- **Add:** `myntra/theme/tokens.ts`, `myntra/theme/palettes.ts` (light, dark, and third `plum` sample theme), `myntra/theme/registry.ts`, `myntra/theme/ThemeContext.tsx`, `myntra/eslint-rules/no-color-literals.js`, `myntra/.eslintrc.js`, `myntra/app/settings.tsx`, `myntra/__tests__/theme.contrast.test.ts`.
- **Change:** Migrate all screens (`_layout.tsx`, `(tabs)/_layout.tsx`, `(auth)/*`, `(tabs)/*`, `product/[id].tsx`, `checkout.tsx`, `orders.tsx`, `+not-found.tsx`, `components/*`), keep splash until theme preference loads, enforce 44x44 touch targets and accessibility labels.

### Task B: Hybrid Recently Viewed with Cross-Device Sync
- **Add:** `backend/models/RecentlyViewed.js`, `backend/services/recentlyViewedService.js`, `backend/controllers/recentlyViewedController.js`, `backend/routes/recentlyViewedRoutes.js`, `myntra/services/recentlyViewed.ts`, `myntra/components/RecentlyViewedStrip.tsx`, `backend/__tests__/recentlyViewed.test.js`.
- **Change:** `myntra/app/product/[id].tsx`, `myntra/app/(tabs)/index.tsx`, `myntra/context/AuthContext.tsx` (merge on login, clear cache on logout).

### Task C: Concurrency-Safe Cart with Save for Later
- **Add:** `backend/services/cartService.js`, `backend/controllers/cartController.js`, `backend/services/orderService.js`, `backend/controllers/orderController.js`, `backend/models/IdempotencyKey.js`, `backend/__tests__/cartCheckout.test.js`.
- **Change:** `backend/models/Bag.js` (CartItem fields: `state`, `priceAtAdd`, `version`, unique `(userId, productId, size)`), `backend/models/Product.js` (`stock`, `isActive`, `category`, `popularityScore`), `backend/routes/Bagroutes.js`, `backend/routes/OrderRoutes.js`, `myntra/app/(tabs)/bag.tsx`, `myntra/app/checkout.tsx`, `myntra/app/product/[id].tsx`.

### Task D: Scalable "You May Also Like" Engine
- **Add:** `backend/models/BrowsingHistory.js` (TTL `expiresAt`, 50-item cap), `backend/config/recommendationWeights.js`, `backend/services/recommendationService.js`, `backend/controllers/recommendationController.js`, `backend/routes/recommendationRoutes.js`, `backend/scripts/benchmark-recommendations.js`, `docs/RECOMMENDATIONS.md`, `myntra/components/RecommendationsSection.tsx`, `backend/__tests__/recommendations.test.js`.
- **Change:** `backend/models/Product.js` & `Wishlist.js` indexes, `myntra/app/product/[id].tsx`, `myntra/app/(tabs)/index.tsx`, `myntra/app/(tabs)/bag.tsx`.

### Task E: My Transactions with Audit and Export
- **Add:** `backend/models/Transaction.js`, `backend/models/WebhookEvent.js`, `backend/models/AuditLog.js`, `backend/services/paymentGatewayMock.js` (clearly labelled HMAC-SHA256 signed mock), `backend/services/transactionService.js`, `backend/controllers/transactionController.js`, `backend/routes/transactionRoutes.js`, `myntra/app/payments.tsx`, `backend/__tests__/transactions.test.js`.
- **Change:** `backend/server.js` (raw body capture for webhook signature verification), `myntra/app/checkout.tsx` (payment options + test/mock confirmation UI), `myntra/app/(tabs)/profile.tsx`.

### Task F: Event-Driven Push Notifications
- **Add:** `backend/models/DeviceToken.js`, `backend/models/NotificationJob.js`, `backend/services/notificationService.js`, `backend/services/pushProvider.js`, `backend/controllers/notificationController.js`, `backend/routes/notificationRoutes.js`, `backend/routes/jobRoutes.js`, `myntra/services/notifications.ts`, `myntra/public/sw.js` (Web Push service worker), `docs/TESTING.md`, `.github/workflows/process-jobs.yml`, `backend/__tests__/notifications.test.js`.
- **Change:** `myntra/app/_layout.tsx` (deep linking & listeners), `myntra/context/AuthContext.tsx`, `backend/services/orderService.js` & `cartService.js` (enqueue real-time order updates and scheduled cart abandonment jobs).

### Deployment & Documentation
- **Add:** `vercel.json`, `api/index.js` (Vercel serverless wrapper for Express), `.env.example`, `reports/YYYY-MM-DD-*.md`, `docs/FINAL_REPORT.md`, root `README.md`.
