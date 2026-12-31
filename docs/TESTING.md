# Testing & Verification Matrix

## 1. Automated Verification Summary

| Suite / Check | Scope | Status |
| --- | --- | --- |
| `backend/__tests__/recentlyViewed.test.js` | Duplicates, 21st item trim, `$max` out-of-order, future clamping, idempotent merge, concurrent 2-device upsert, inactive product hiding | **Pass** |
| `backend/__tests__/cartCheckout.test.js` | Idempotent parallel adds, `409` optimistic lock version conflict, 2-buyer last-unit race, double-tap checkout, price change confirmation, discontinued blocking, payment failure stock rollback | **Pass** |
| `backend/__tests__/recommendations.test.js` | Cold start (guest & product page), 50-item TTL `BrowsingHistory`, cart/current exclusions, cache hit & invalidation on wishlist mutation | **Pass** |
| `backend/__tests__/transactions.test.js` | 5 parallel duplicate webhooks, bad signature `401`, monotonic out-of-order guard, filter/sort/cursor pagination, cross-user `403`, valid PDF receipt, 10,050-row CSV streaming + formula injection escaping | **Pass** |
| `backend/__tests__/notifications.test.js` | Token register/unbind, atomic concurrent job claim, 5-attempt backoff + `dead`, `+15m` receipt check & `DeviceNotRegistered`/HTTP `410` deactivation, cart abandonment cancellation, quiet hours & order exemption, `/api/jobs/process` secret | **Pass** |
| `myntra/__tests__/theme.contrast.test.ts` | WCAG AA 4.5:1 text & 3.0:1 UI contrast across `light`, `dark`, `plum` + `ThemeRegistry` resolution | **Pass** |
| `myntra/__tests__/recentlyViewed.test.ts` | Offline view queue & reconnect flush, guest merge clears guest list only after server confirmation, logout cache wipe | **Pass** |
| `myntra/components/__tests__/ThemedText-test.tsx` | Theme-aware text rendering snapshot | **Pass** |

## 2. Push Notifications App State & Device Matrix (Task F)

Remote push notifications on Expo SDK 52+ / 53+ require a native **development build** on a physical device (not Expo Go) plus EAS/FCM/APNs credentials, and Web Push requires generated VAPID keys and HTTPS.

| Platform / App State | Expected Behaviour | Verification Status |
| --- | --- | --- |
| **Backend Queue & Scheduler (`/api/jobs/process`)** | Atomic lease claiming, batching up to 100, backoff/dead-letter, receipt check `+15m`, `DeviceNotRegistered` / HTTP `410` deactivation | **Tested** (Automated Jest/Supertest with mocked Expo & Web Push transports) |
| **Android / iOS — Foreground** | `setNotificationHandler` displays banner/sound; `addNotificationReceivedListener` receives payload | **Untested on physical device** (requires EAS dev build + FCM/APNs credentials) |
| **Android / iOS — Background** | Tapping notification invokes `addNotificationResponseReceivedListener` and deep-links to `data.url` (`/orders`, `/(tabs)/bag`) | **Untested on physical device** (requires EAS dev build + FCM/APNs credentials) |
| **Android / iOS — Terminated** | Cold launch reads `getLastNotificationResponseAsync()` and navigates to `data.url` | **Untested on physical device** (requires EAS dev build + FCM/APNs credentials) |
| **Web — Service Worker (`myntra/public/sw.js`)** | Registers `/sw.js`, subscribes via `PushManager` with `VAPID_PUBLIC_KEY`, opens/focuses target route on `notificationclick` | **Untested in live browser** (requires generated VAPID keys + deployed HTTPS origin) |

## 3. Running Device Tests Once Credentials Are Added

1. Generate VAPID keys (`npx web-push generate-vapid-keys`) and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `EXPO_PUBLIC_VAPID_PUBLIC_KEY`.
2. Build a native development client with EAS (`cd myntra && npx eas build --profile development --platform android`).
3. Login in the app, tap **Appearance & Settings → Order & Cart Alerts** to register the token, and trigger `PATCH /api/order/:id/status` or `POST /api/jobs/process` to verify Foreground, Background, and Terminated delivery.
