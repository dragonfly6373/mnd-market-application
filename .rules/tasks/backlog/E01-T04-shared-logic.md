# E01-T04 Shared Logic Package

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D5, D11, §5.3–5.4; [SAD](../../specs/02-1_SAD_Storefront.md) §5
- **Backend Contracts:** none
- **Prerequisites:** E01-T01, E01-T03
- **Status:** backlog

## Objective
Create `packages/shared-logic`: `useClusterStore` (id, name, publishable key; persisted), `useCartStore` (stall ID → cart ID, current stall; persisted, IDs only), `useSessionStore` (memory only); a storage wrapper that survives a throwing or empty store; `createQueryClient()` (retry only network and 5xx, at most 2; never mutations) and `createQueryKeys(domain)`; `formatVnd()` (`35.000 ₫`); `getTimeSlot(date)` and `toMarketTime(date)` (`HH:mm` in `Asia/Ho_Chi_Minh`). Depends only on `api-client`. No DOM or Zalo imports.

## Acceptance Criteria
- [ ] Time-slot tests cover every boundary in SAD §5.3, including 04:59, 05:00, 10:00, 14:00, 20:00, and a device in another time zone
- [ ] Store tests show persisted state holds only IDs, the cluster name, and the publishable key, and that a throwing storage falls back to defaults
- [ ] Query client tests show 4xx is not retried and 5xx is retried at most twice
- [ ] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [ ] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [ ] Read the cited ADR decisions and SAD sections
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
