# Epic 10: Storefront Search

**Status:** IN PROGRESS (autopilot run 25, 2026-12-04): T01, T02 approved; T03 written, blocked on the host e2e run
**Phase:** F
**Goal and ownership:** a buyer types a word in a search bar (web: a strip below the header; Mini App: home) and reads a paged results page `/search?q=` over the backend `GET /search`; a result opens its stall (user decision 2026-12-04 (follow-up 9)).
**Reading list:** [ADR-030](../adr/030-storefront-search.md); [plan](../plans/storefront-search-plan.md); backend ADR-087 and `CatalogSearchController`
**Prerequisites and boundaries:** built `GET /search` (the backend switch is off by default: `404` is "search unavailable"). No suggestions, filters, recent searches or product deep link (ADR-030 §2).

## Tasks

- [x] E10-T01: search read, URL helpers, problem mapping, hook, mock. [brief](completed/E10-T01-search-shared-logic.md)
- [x] E10-T02: bar, results components, page and route in both apps. [brief](completed/E10-T02-search-ui-and-apps.md)
- [ ] E10-T03: stubbed e2e (strict) in both apps; written and listed, **blocked on the host run**. [brief](active/E10-T03-search-e2e.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, the changed vitest files and those of the touched components, `yarn build`, `npx playwright test --list`; e2e host only.

## Notes
- 2026-12-04: created by autopilot run 25.
