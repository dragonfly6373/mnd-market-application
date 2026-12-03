# Epic 09: Order Returns

**Status:** IN PROGRESS (autopilot run 24, 2026-12-04): T01–T03 approved; T04 written, blocked on the host e2e run. Archive when the host confirms.
**Phase:** F
**Goal and ownership:** a buyer returns delivered goods from the order detail in both apps: request (lines, quantities, optional note), see the order's returns with status and refunded amount, cancel while nothing was inspected (user decision 26d: 7 calendar days after delivery, refund to the original payment method, restock after staff inspection).
**Reading list:** [ADR-029](../adr/029-order-returns.md); [plan](../plans/order-returns-plan.md); backend note `/contracts/backend-notes/2026-12-04-order-returns-routes.md`
**Prerequisites and boundaries:** Epic 08 (complete). No staff inspection UI (`mnd-admin-webapp`); **wallet credit is blocked, not built** (ADR-029 D9).

## Tasks

- [x] E09-T01: returns reads, request and cancel in shared-logic plus the contract-following mock. [brief](completed/E09-T01-returns-shared-logic.md)
- [x] E09-T02: `OrderReturns` component and the section on both order detail pages. [brief](completed/E09-T02-returns-ui-and-apps.md)
- [x] E09-T03: Vietnamese refusal copy for every reason the backend defines (provisional for a `409` without `reason`). [brief](completed/E09-T03-returns-refusal-copy.md)
- [ ] E09-T04: stubbed e2e (strict) in both apps; written and listed, **blocked on the host run**. [brief](active/E09-T04-returns-e2e.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, the changed vitest files and those of the touched components, `yarn build`, `npx playwright test --list`; e2e host only.

## Notes
- 2026-12-04: created and built by autopilot run 24. Open: store run 34 `reason` codes (copy reads them first); a delivery date on the order read (client window countdown); a reason list route (reason picker); wallet credit (blocked).
