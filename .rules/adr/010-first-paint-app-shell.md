# ADR-010: `buyer-web` Paints a Static App Shell From `index.html`, With Critical CSS Built From the Layout Partials

**Status:** APPROVED (2026-11-26). The user chose a hand-written shell, not a pre-rendered one, at the E02-T14 activation, and approved this record with the startup statement the same day.
**Date:** 2026-11-26
**Scope:** How `buyer-web`'s first paint happens before any JavaScript or external CSS: the shell markup, how its CSS is produced and inlined, how the main stylesheet stops blocking rendering, and the checks that keep them in step. The Mini App is out of scope (its host page is not `index.html`).
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §11, §13
**Related ADRs:** [ADR-001](001-storefront-architecture.md) D3 (no server-side rendering), D12 (Sass modules and tokens), D14 (FCP under 1.0 s)

---

## 1. Problem

ADR-001 D14 sets an FCP budget under 1.0 s for a mid-range phone on 4G. `measure:fcp` (Lighthouse's mobile throttling, SAD §13) gave 1,784 ms at the Phase A baseline (2026-11-23). It gives **2,064 ms** on 2026-11-26 (runs 2,080, 2,064, 2,044, 2,068, 2,060).

The Phase A timeline shows why:

- the HTML arrives at about 570 ms;
- the external stylesheet is render-blocking and ends at about 1,260 ms;
- nothing contentful exists until React renders, after `vendor-react` arrives (about 1,670 ms).

`index.html` has an empty `<div id="root">`. So even an instant script could not paint before the stylesheet arrives. Shrinking the JavaScript alone cannot meet the budget.

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | The shell | **Hand-written** (user, 2026-11-26) static markup inside `<div id="root">` in `index.html`. It holds the app header with the brand text "MND Market", the navigation bar (bottom on phones, as the real layout), and a loading line "Đang tải…" in the main area. It uses the **same class names** as `AppLayout` (`app-shell`, `app-header`, `app-header__inner`, `app-brand`, `app-nav`, `app-main`). It has text, so the browser counts it as contentful. It holds no links or data that could go stale, and nothing interactive. `createRoot().render` replaces it. Pre-rendering `AppLayout` with `react-dom/server` is rejected (build-time server rendering, ADR-001 D3). |
| D2 | Critical CSS | **Generated at build time from the real layout rules**, not copied. The header, navigation, and main-area rules move from `_layout.scss` into a partial (`_frame.scss`). The app's style entry and a new `src/styles/shell.scss` both `@use` it. `shell.scss` also uses the `@mnd-market/styles` tokens and base rules, so it emits the `:root` custom properties the frame needs. A small Vite plugin in `vite.config.js` compiles `shell.scss` with the existing `sass` dependency and inlines the result as one `<style>` in `<head>` through `transformIndexHtml`. There is no new dependency and no CDN (ADR-001 D12). |
| D3 | The main stylesheet | **No longer render-blocking.** The same plugin marks Vite's generated stylesheet link `media="print"` with `data-app-styles`. `main.jsx` switches it to `media="all"` and waits for it to load before the first `render`. So the shell stays on screen until the full styles apply, with no flash of unstyled content. There is no inline event handler, which keeps a future `script-src 'self'` content security policy possible. `<noscript>` keeps a normal `<link rel="stylesheet">`. |
| D4 | Staying in step | Tests cover three things. (a) The inline CSS has no literal colour except the token definitions in `:root`; every other colour is a `var(--…)`. (b) A browser check on the home route at 360 px and on desktop compares the shell's header and navigation boxes with the real ones after mount (equal within 1 px), and asserts CLS = 0 from a `PerformanceObserver`. (c) The inline `<style>` stays under a size budget of 8 kB, so the critical CSS cannot grow into the full stylesheet. A change to `_frame.scss` changes both outputs at once. |
| D5 | Budget evidence | `measure:fcp` median under 1,000 ms, recorded with the run values in SAD §13. If the shell cannot reach it on this profile (the HTML alone arrives at about 570 ms), the measured result is recorded with a follow-up task, as ADR-001 D14 allows. It is never marked as passed. |
| D6 | Platforms | `buyer-web` only. `buyer-zalo-app` builds unchanged; the ZMP host loads its own page. The `theme-color` meta stays a literal, as HTML metadata, not CSS. |

## 3. Deferred or Rejected

- **Deferred:**
  - Per-route shells, such as a stall-page skeleton.
  - Self-hosting a subset of the icon font in the shell. It shows no icons; their space is reserved by the same rules.
  - Preloading `vendor-react` with a higher fetch priority.
- **Rejected:**
  - Pre-rendering with `react-dom/server` (D1).
  - A critical-CSS extraction library such as `critters` or `beasties` (a new dependency, when D2 already gives the same rules from the source).
  - The `media="print" onload=…` inline-handler pattern (D3).
  - Hand-copied colours or sizes in `index.html` (ADR-001 D12).

## 4. Consequences

- **E02-T14** delivers D1–D6.
- **SAD:** §11 (the frame partial and the shell entry), §13 (the new FCP figures).
- Later layout changes to the header, the navigation, or the main area go into `_frame.scss`. The D4 browser check fails if the shell markup no longer matches.
- Task IDs: E02-T14.
