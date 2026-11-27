# E02-T17 Dine-In Seating and the Stall's Delivery Note (J3)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (verified 2026-11-26)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md); plan [stall-profile-plan](../../plans/stall-profile-plan.md)
- **Specs & ADRs:** [ADR-008](../../adr/008-stall-profile-capabilities.md) D2, D5, D6 (approved 2026-11-25); [ADR-001](../../adr/001-storefront-architecture.md) D9, D12; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J3, §9, §12
- **Backend Contracts:** `GET /local-market/stalls/{stallId}` (and `?storeId=`) gains `dineIn {available, seats}` and `deliveryNote` ([backend ADR-062](../../backend-api/adr/062-stall-dine-in-and-delivery-note.md) D3: `seats` 1–200 or `null`, `null` when `available` is `false`; `deliveryNote` trimmed, at most 160 characters, no control characters, `null` while the stall does not offer self-delivery; published when saved, D4). Accepted as R14; built by backend **E19-T14** after **E19-T04**, neither started (backend `adr/INDEX.md`, checked 2026-11-26). Until then, the provisional stall mock in `@mnd-market/shared-logic/mocks` (RULES §3).
- **Prerequisites:** E02-T03 stall page (approved 2026-11-23); E02-T16 delivery-area badge (approved 2026-11-26, touches the same header); ADR-008 (approved 2026-11-25); R14 accepted (backend ADR-062, approved 2026-11-25)
- **Status:** approved (2026-11-27)

## Objective
On the stall page (J3) of `buyer-web` and `buyer-zalo-app`, show:
- **Dine-in seating** (ADR-008 D2): "Có chỗ ngồi tại quầy · <n> chỗ", or "Có chỗ ngồi tại quầy" when `seats` is `null`, with the icon `silverware-fork-knife`. Nothing when `dineIn.available` is not `true`. It is information only: it is not a fulfillment mode and is not selectable.
- **The stall's delivery note**: the text under the self-delivery mode ("Giao trong <cluster>" or "Giao tận nơi"), only when the stall offers `SELF_DELIVERY` and the note is not empty.

Owning code: `toStallProfile()` and the provisional stall mock in `@mnd-market/shared-logic`; `StallHeader` in `@mnd-market/ui`; both apps' stall pages only if their props change.

Exclusions: no dine-in order mode or listing filter (ADR-008 §3, deferred); no change to checkout or the cart; no photos (E02-T18); no settings screens (`mnd-admin-webapp`).

## Acceptance Criteria
- [x] `toStallProfile()` keeps only `dineIn` → `{ seats }` (an integer 1–200, else `null`) when `available === true`, else `null`; and `deliveryNote` as a trimmed string of at most 160 characters with control characters rejected, else `null`, and `null` when the stall has no `SELF_DELIVERY`. Unknown or malformed values never reach the cache (unit tests in `shared-logic`)
- [x] `StallHeader` shows the seating line with and without a count, and nothing without seating; the note sits under the self-delivery mode, as plain text (no HTML, no links), and nowhere for a pickup-only stall (unit tests in `ui`, axe clean)
- [x] The provisional mock carries `dineIn` and `deliveryNote` in the shape of backend ADR-062 D3, with at least one stall with seats, one without a count, one without seating, and one with a note
- [x] Both apps: the stall page at 360 px and on desktop (web), and in the emulated Zalo host (Mini App), shows both, without sideways scroll; e2e passes; axe clean
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass
- [x] No secret, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage; the note is never logged (backend ADR-062 D5; ADR-008 D6)

## Implementation Steps
- [x] Read SAD §4 J3, §9; `stalls.js` and its test; the stall mock; `Stall.jsx` and its test and styles; both `StallPage.jsx` and their tests and e2e
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slice (adapter and mock, then the header) and run focused validation
- [x] Run the required gates; update SAD §4 J3 and §9, and the stall mock's PROVISIONAL note

## Session Notes & Progress Ledger
### 2026-11-26 (Session 1)
- **Verified:** staged from the Epic 02 checklist line and activated in the same session, at the user's request ("Activate E02-T17"). Prerequisites checked: `tasks/completed/E02-T03-*` and `tasks/completed/E02-T16-delivery-area-badge.md` are `approved`; ADR-008 is APPROVED (2026-11-25); backend `adr/INDEX.md` lists ADR-062 as APPROVED 2026-11-25, "Authorizes E19-T14. Not implemented." `git status` before activation: E02-T20's uncommitted close-out only. No gate run yet.
- **References Consulted:** RULES §5, §8; `tasks/README.md`; Epic 02; stall-profile plan; ADR-008; backend ADR-062 and `adr/INDEX.md`; `stalls.js`; `Stall.jsx`.
- **Changes:** this brief, created directly in `tasks/active/`; Epic 02 link.
- **Blockers/Decisions:**
  - Backend E19-T04 and E19-T14 are not built, so this task uses the provisional stall mock.
  - The stall-profile plan (§2) says E02-T17 and E02-T18 "close only once the backend task is built". Earlier Epic 02 tasks closed on mocks. Ask the user at ready for review which rule applies.
- **Next:** after the user approves the startup statement, read the files in the first step.

### 2026-11-26 (Session 1, checkpoint: ready for review)
- **Hypothesis:** only the adapter, the mock and `StallHeader` need to change, because both stall pages pass `stall` straight to `StallHeader`. That held: neither `StallPage.jsx` changed.
- **Verified:**
  - Focused: `npx vitest run packages/shared-logic/src/stalls` 10/10; `packages/ui/src/components/Stall.test.jsx` 6/6; both apps' `e2e/stall.spec.js` (web 6/6 at phone-360 and desktop, Zalo 2/2).
  - **Discriminating run:** with the note's `overflow-wrap: anywhere` removed, the new "longest delivery note" test failed: sideways overflow of 217 px at 360 px and 1,009 px on desktop. Restored, it passes.
  - Gates: `yarn lint` pass; `yarn test` 43 files, **371/371**; `yarn check:deps` "Dependency direction OK."; `yarn build` both apps; `yarn test:e2e` **54/54** web and **15/15** Zalo in two full runs. One earlier full run had 2 web failures, not identified, during a slow run (1.2 min instead of about 35 s); see the decision below.
  - Browser check at 360 px: screenshot `stall-closed.png` (Bếp Cô Ba): modes, then the note, then "Có chỗ ngồi tại quầy · 12 chỗ". Zalo checked in the emulated host only, not on a device.
  - Secret scan of the code diff: no match. The note is never logged.
- **References Consulted:** SAD §4 J3, §9; ADR-008 D2, D5, D6; backend ADR-062 D2, D3, D5; `stalls.js` and its test; `stalls.mock.js`, `listings.mock.js`; `Stall.jsx`, `Stall.test.jsx`, `_stall.scss`; `icons.scss`; both `StallPage.jsx` and `e2e/stall.spec.js`.
- **Changes:**
  - `packages/shared-logic/src/stalls/stalls.js`: `toStallProfile()` adds `dineIn` (`{ seats }` with an integer 1–200 or `null`, only when `available === true`, else `null`) and `deliveryNote` (trimmed; `null` when empty, over 160 code points, containing a control character, or when the stall has no `SELF_DELIVERY`).
  - Mock (PROVISIONAL, backend ADR-062 D3 shape): `MOCK_STALLS` gains `dineIn` and `deliveryNote`. Bếp Cô Ba has 12 seats and a note. Cơm Nhà Lan has no seating and a note. Ăn Vặt Bé Na has seating with no count and a stored note, withheld because it is pickup only. Chè Cô Tư and Phở Đêm Tâm have neither. `toMockStallProfile` returns `{ available: false, seats: null }` by default and `deliveryNote: null` without self-delivery.
  - `packages/ui/src/components/Stall.jsx`: under the modes, the note line (`message-text-outline`, hidden label "Ghi chú giao hàng:", the text as a React text node), then the seating line (`silverware-fork-knife`). `_stall.scss`: `.stall-header__note` wraps long words.
  - Tests: `stalls.test.js` (+3: seating, note, mock shape), `Stall.test.jsx` (+1), web `stall.spec.js` (assertions + the longest-note test), Zalo `stall.spec.js` (assertions + Bếp Cô Ba).
  - SAD §4 J3 and §9 updated.
- **Blockers/Decisions:**
  - **For the user, close rule:** the stall-profile plan §2 says E02-T17 closes "only once the backend task is built" (E19-T14 after E19-T04, neither started). Earlier Epic 02 tasks closed on the mock.
  - **For the user, found outside this task (E02-T20):** the returning-buyer "total CLS 0" assertion in `apps/buyer-web/e2e/first-paint.spec.js` is intermittent on desktop: 1 failure in 10 runs with `--repeat-each=5`, and 2 in 30 with `--repeat-each=30`. Each failure is one shift of 0.0000022. A text box of about 22×31 px at (629, 392), whose node is gone by the time it is reported, becomes 28×29 at (626, 393). This matches the "Đang tải món…" loading-icon glyph being redrawn when the icon font arrives (`font-display: block` is already set). Not caused by this task: no home code changed. Not fixed here; the instrumentation used to find it was removed and the spec is unchanged.
- **Next:** user review and the two decisions above.

### 2026-11-26 (Session 1, user decisions)
- **Decisions:** (1) E02-T17 may close on the provisional mock (recorded in stall-profile plan §5 and Epic 02 notes). (2) The intermittent CLS failure becomes **E02-T21**, staged in `tasks/backlog/E02-T21-loading-icon-glyph-shift.md`, in Epic 02 and the storefront plan.
- **Next:** explicit approval of E02-T17.

### 2026-11-27 (approved)
- **Verified:** approved by the user on the provisional stall mock (close rule of 2026-11-26). Not committed yet.
- **Changes:** status `approved`; brief moved to `tasks/completed/`; Epic 02 and the stall-profile plan ticked; `adr/INDEX.md` ADR-008 status updated.
- **Next:** when backend E19-T04 and E19-T14 are built, check `toStallProfile()` against the real profile (E02-T08 or the first task after them).
