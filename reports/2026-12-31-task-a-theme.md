# Task A Report: Theme and Dark Mode Architecture

**Date:** 2026-12-31

## Summary (for Daily Update)
Implemented a full semantic theming architecture across the Expo app with `ThemeRegistry`, `AppThemeProvider`, `useTheme()`, and persistent `system | light | dark | plum` preferences loaded before splash screen hide. Migrated every screen, tab bar, header, modal/alert, and input to semantic palette tokens with >=44×44 touch targets and accessibility labels, added a custom ESLint rule preventing color literals outside `theme/`, and verified WCAG AA contrast ratios across all three registered palettes via Jest.

## What Was Built & Key Files
- **Tokens & Palettes:** `myntra/theme/tokens.ts`, `myntra/theme/palettes/light.ts`, `myntra/theme/palettes/dark.ts`, `myntra/theme/palettes/plum.ts` (3rd sample theme).
- **Registry & Provider:** `myntra/theme/registry.ts` (`ThemeRegistry`), `myntra/theme/ThemeContext.tsx` (AsyncStorage persistence, `Appearance` listener while in `system` mode).
- **Splash Guard & Navigation:** `myntra/app/_layout.tsx` (holds splash screen until both fonts and persisted theme finish loading), `myntra/app/(tabs)/_layout.tsx`, `myntra/app/(auth)/_layout.tsx`.
- **Theme Switcher UI:** Quick selector in `myntra/app/(tabs)/profile.tsx` and dedicated `myntra/app/settings.tsx`.
- **Screen & Component Migration:** Migrated `index.tsx`, `categories.tsx`, `wishlist.tsx`, `bag.tsx`, `profile.tsx`, `login.tsx`, `signup.tsx`, `product/[id].tsx`, `checkout.tsx`, `orders.tsx`, `+not-found.tsx`, `ThemedText.tsx`, `ThemedView.tsx`, `Collapsible.tsx`, `ParallaxScrollView.tsx`, `StateView.tsx`.
- **Enforcement:** `myntra/eslint-rules/no-color-literals.js` + `myntra/.eslintrc.js`.
- **Shared Foundations:** `backend/config/db.js`, `backend/config/env.js`, `backend/middleware/auth.js`, `backend/middleware/validate.js`, `backend/middleware/errorHandler.js`, `backend/middleware/rateLimit.js`, `myntra/services/api.ts`, `myntra/utils/storage.ts`, `myntra/context/AuthContext.tsx`.

## Decisions & Trade-offs
- Adjusted `lightPalette.primary` (`#C2184B`) and `darkPalette.primary` (`#FF6B93`) slightly from raw `#ff3f6c` so small primary links and text on primary buttons strictly meet WCAG AA 4.5:1 contrast while keeping Myntra's signature rose-crimson identity.
- Wired custom ESLint rule via `--rulesdir eslint-rules` instead of a local `file:` symlink package so linting works cleanly on Windows without symlink permissions.

## Verification Results
- `cd myntra && npx tsc --noEmit`: **Pass** (0 errors).
- `cd myntra && npm run lint`: **Pass** (0 errors, 0 warnings; `no-color-literals` active).
- `cd myntra && npm test`: **Pass** (2 test suites, 9 tests passed — 8 WCAG AA & registry tests in `__tests__/theme.contrast.test.ts` + 1 snapshot test in `ThemedText-test.tsx`).

## Known Limitations & Next Step
- Visual appearance in iOS/Android simulators and browser screenshots will be captured after deployment.
- **Next:** Task B — Hybrid Recently Viewed with Cross-Device Sync.
