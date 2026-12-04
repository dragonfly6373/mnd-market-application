# Unparked Buyer Features Input Processing Summary

**Source:** `.rules/input/MARKET-DECISION-2026-12-04-unpark-four-buyer-features.md` ("MARKET-DECISION 2026-12-04: unpark four buyer features").
**Processed:** 2026-12-04, per RULES §6–§8 (autopilot run 34).
**Decision:** the user unparked all four, in this order. Minor defaults are ASSUMPTIONs in the ADR and briefs.
**Outputs:**
- [ADR-034](../adr/034-unparked-buyer-features.md) (APPROVED, autopilot);
- the [Storefront SAD](02-1_SAD_Storefront.md) (updated per task as each is built);
- the [implementation plan](../plans/unparked-buyer-features-plan.md);
- [Epic 12](../tasks/completed/12-unparked-buyer-features.md), E12-T01..T04;
- backend requests: `MARKET-REQ-2026-12-04-search-refinements` (R42, answered: backend ADR-094 and ADR-095; file in `/contracts/backend-requests/`).

**Input file status:** removed 2026-12-04 (run 36) after Epic 12 closed (autopilot: every gate pre-approved); readable at `git show 18e0bc8:.rules/input/MARKET-DECISION-2026-12-04-unpark-four-buyer-features.md`.

## Mapping

| Proposal section | Disposition | Where |
|---|---|---|
| 1 Return reason and note | **Adopted with changes.** Picker optional (the store requires none), five provisional ids | ADR-034 D1; E12-T01 |
| 2 Wallet entry | **Adopted.** Top-up, history, hold countdown stay deferred | ADR-034 D2; E12-T02 |
| 3 Contact phones | **Adopted.** Rules from the store's errors | ADR-034 D3; E12-T03 |
| 4 Search refinements | **Adopted, blocked** on store fields | ADR-034 D4; E12-T04; MARKET-REQ |

## Facts Checked Against the Sources (2026-12-04)

- `ReturnRequestBody.Line` has `reasonId` (max 200) and `note` (max 500), both optional; `OrderReturnService` stores them with no existence check; `OrderReturnView.Line` returns `reasonId` and no note.
- V100 seeds the five reason ids named in the input.
