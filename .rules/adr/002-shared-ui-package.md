# ADR-002: Both Apps Share Their Presentational Components Through `packages/ui`

**Status:** APPROVED (2026-11-23). The user chose this option while activating E01-T06 and approved the record as written the same day.
**Date:** 2026-11-23
**Scope:** The repository layout and dependency direction for React DOM components that both apps render. It supersedes in part [ADR-001](001-storefront-architecture.md) D2 (the package list) and the [Storefront SAD](../specs/02-1_SAD_Storefront.md) §2 rule that "the dialog component" lives in each app.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §2, §11
**Backend records relied on:** none

---

## 1. Problem

E01-T06 must give the Zalo Mini App "the same loading/empty/error states and `ConfirmDialog` behaviour as the web shell". E01-T05 built those components inside `apps/buyer-web/src/components/`:

- `Icon`, `LoadingState`, `EmptyState` and `ErrorState` with `errorCopy`;
- `ConfirmDialog` and `useConfirm`, covering the ADR-001 D6 stall switch;
- their SCSS partials;
- 29 jsdom tests and an axe helper.

ADR-001 D2 allows three packages: `api-client`, `shared-logic` and `styles`. SAD §2 says packages contain no React DOM code, that platform bindings, including "the dialog component", live in each app, and that apps never import each other. Under those rules, the Zalo app would need a second copy of the focus-trap, dismissal and error-copy logic, and the two copies would drift.

Facts checked on 2026-11-23:

- **Both apps render React DOM.** The Mini App runs React 18 in Zalo's webview, and Zalo loads the bundle's scripts and CSS from `app-config.json` (`zmp-cli-core` `buildApp`, `zmp-vite-plugin` 1.1.6). Nothing in these components needs a platform API:
  - the dialog uses the standard `<dialog>` element;
  - the states use the MDI font from `packages/styles`.
- **What is platform-specific.** Navigation is a browser router on the web and the `/zapps/<APP_ID>` basename in Zalo. Opening a Zalo chat, sign-in and storage (`zmp-sdk` `nativeStorage`) differ too, as does the app frame: the web draws its own header, while Zalo draws a native one.

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Where shared components live | **New fourth package `packages/ui` (`@mnd-market/ui`).** It holds React DOM presentational components that both apps render the same way. To start, those are `Icon`, `LoadingState`, `EmptyState`, `ErrorState` and `errorCopy`, `ConfirmDialog` and `useConfirm`, moved from `apps/buyer-web` with their tests. ADR-001 D2's list becomes `api-client`, `shared-logic`, `styles` and `ui`. |
| D2 | What `ui` may not contain | No platform SDK (`zmp-sdk`) and no router (`react-router`), so anything that navigates, such as the app layout, nav links and route errors, stays in each app. No stores, queries or API calls: components take data and callbacks as props. Platform bindings still live in the apps (SAD §2). |
| D3 | Dependency direction | Apps may use `ui`. `ui` may use `shared-logic`, only for `ErrorKind` and other non-React constants or helpers, and `styles`, only Sass `@use` of `@mnd-market/styles/mixins` and `/breakpoints`, never the `:root` entry. `shared-logic`, `api-client` and `styles` never use `ui`. E01-T07's dependency-direction check enforces this table. |
| D4 | Component styles | `ui` ships its SCSS partials as `@mnd-market/ui/styles` (the `sass` export condition), using tokens only. Each app's single style entry uses `@mnd-market/styles` first, then `@mnd-market/ui/styles`, then its own partials (ADR-001 D12 unchanged). Components never import a stylesheet. |
| D5 | Tests | `ui` tests run in their own jsdom Vitest project. The axe helper moves to `@mnd-market/ui/testing`, which is for tests only and never imported by app code. |

## 3. Deferred or Rejected

- **Rejected:** a second copy in the Zalo app, because the two would drift on the D6 dialog's accessibility rules. Importing `apps/buyer-web` from `apps/buyer-zalo-app` is rejected too, because apps never import each other. `zmp-ui` and any other UI component library stay rejected (ADR-001 D12).
- **Deferred:** app layout pieces (header, bottom navigation). They depend on the router and on each platform's frame, so they stay in the apps until a later task shows a shared form is worth it.

## 4. Consequences

- **E01-T06 grows:**
  - it creates `packages/ui`;
  - it moves the components, styles and tests out of `apps/buyer-web`, whose imports change and whose behaviour does not; buyer-web's unit and e2e tests must still pass;
  - it then builds the Zalo shell on the same package.
- **SAD:** §2 (layout, the dependency table, and the `buyer-web` shell subsection) and §11 (style entry order) are updated with this ADR.
- **Epic 01:** E01-T07's dependency-direction check includes `ui`.
- `INDEX.md` marks ADR-001 D2 as superseded in part by this ADR.
