# Plan: Storefront Search

## 1. Scope & References
- **Owner:** not assigned and autopilot agent (run 25)
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); [Epic 10](../tasks/completed/10-storefront-search.md)
- **Objective:** a buyer searches the selected cluster's catalog from a search bar and reads a paged results page, in both apps, over the backend `GET /search`.
- **Boundaries:** `packages/shared-logic` (search), `packages/ui`, `apps/buyer-web`, `apps/buyer-zalo-app`. No suggestions, no recent searches, no filters, no product deep link.
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J12, §9
- **ADRs:** [ADR-030](../adr/030-storefront-search.md); source: user decision 2026-12-04 (follow-up 9) (no `input/` file, so no processing summary)
- **Backend Dependencies:** built `GET /search` (backend ADR-087, switch `store.search.enabled` off by default) and `GET /local-market/stalls?storeId=`. No `MARKET-REQ` (ADR-030 D4).

## 2. Dependency Graph & Critical Path
T01 (shared-logic, mock) → T02 (UI, both apps) → T03 (e2e). The Mini App and the web page share T01 and the UI components of T02.

## 3. Work Breakdown Structure
- [x] E10-T01: search read, URL helpers, problem mapping, hook, mock.
- [x] E10-T02: `HeaderSearch`, `SearchResults`, `SearchPage`, route and entry point in both apps.
- [x] E10-T03: stubbed e2e (strict) in both apps; host PASSED at 5436ef1 (run 26).

## 4. Phase Verification Gates
- **Entry:** ADR-030 approved. **Exit:** lint, check:deps, the changed vitest files, build, `npx playwright test --list`; e2e on the host only.

## 5. Decisions & Progress
- 2026-12-04: created by autopilot run 25.
