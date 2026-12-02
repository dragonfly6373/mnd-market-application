# E05-T08 Epic Gate (second run)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** sandbox/main
- **Parent Epic:** [05-booking.md](../05-booking.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-017](../../adr/017-booking-client.md), [ADR-018](../../adr/018-backend-answers-2026-12-02.md), [ADR-019](../../adr/019-user-decisions-r26-r30.md)
- **Backend Contracts:** R31, R32, R33, R34 built; **R35 sent, unanswered**
- **Prerequisites:** E05-T01..T05, T07 approved; E05-T02 approved
- **Status:** approved (autopilot, 2026-12-02): **partial gate, the epic stays open**

## Objective
Record the state of Epic 05 after the picker: what is built, what stays provisional, what blocks the archive.

## Acceptance Criteria
- [x] SAD J11 and the contracts row say what is built and what is provisional (R35).
- [x] Every request of the epic is in the README with its outcome: R30 answered by the user (ADR-019), R31 and R34 built, R32 built, R33 built in the code, **R35 sent**.
- [x] Host e2e of E05-T03, T04, T05 (5a6c4bd) and E05-T07 (71bf950) confirmed.
- [x] Host e2e of `slot-picker.spec.js` in both apps: **PASSED on host e2e at cee8e55, orchestrator 2026-12-02; spec fix cee8e55** (buyer-web 94/94, buyer-zalo-app 39/39; the spec had expected "1 món" after a quantity-2 hold, the count is the sum of quantities, ADR-005 D8).
- [ ] R35 answered and built, and the provisional lookup adapter and mock replaced by the built route (**open: blocks the archive**).

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 13)
- **Verified:** gates as in E05-T02. Nothing else changed.
- **Decisions:** the epic is **not archived**: E05-T09 (align with the built lookup, once R35 is answered) is the last task.
- **Next:** the backend's answer to R35; then E05-T09.
