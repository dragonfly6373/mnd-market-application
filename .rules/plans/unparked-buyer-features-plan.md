# Plan: Unparked Buyer Features

## 1. Scope & References
- **Owner:** not assigned and autopilot agent (run 34)
- **Parent Roadmap/Epic:** [tasks/README.md](../tasks/README.md); [Epic 12](../tasks/completed/12-unparked-buyer-features.md)
- **Objective:** return reason and note, account wallet entry, contact phones, search refinements.
- **Boundaries:** `packages/shared-logic`, `packages/ui`, `apps/buyer-web`, `apps/buyer-zalo-app`. No merchant screens.
- **Specs:** [Storefront SAD](../specs/02-1_SAD_Storefront.md)
- **ADRs:** [ADR-034](../adr/034-unparked-buyer-features.md) (amends ADR-029, ADR-030, ADR-031)
- **Backend Dependencies:** built routes for T01 to T03; open `MARKET-REQ-2026-12-04-search-refinements` for T04.

## 2. Dependency Graph & Critical Path
T01 → T02 → T03 in sequence (shared account-page navigation from T02 on). T04 depends on the external store answer; only parts needing no new field may be built.

## 3. Work Breakdown Structure
- [x] E12-T01: return reason and note (ADR-034 D1).
- [x] E12-T02: wallet entry (D2).
- [x] E12-T03: contact phones (D3).
- [x] E12-T04: search refinements (D4), done (run 36).

## 4. Phase Verification Gates
- **Entry Criteria:** ADR-034 approved.
- **Exit Criteria:** scoped vitest, lint, check:deps, build, `playwright --list` for new specs; host e2e pending.

## 5. Decisions & Progress
- 2026-12-04: plan created; progress is kept in the epic.
