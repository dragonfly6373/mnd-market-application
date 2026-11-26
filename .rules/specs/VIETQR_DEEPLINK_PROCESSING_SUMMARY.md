# VietQR Deep Link Input Processing Summary

**Source:** `.rules/input/VietQR_DeepLink_Integration.md` ("VietQR Direct Payment & Deeplink Integration Technical Specification").
**Processed:** 2026-11-25, per RULES §6–§8.
**Decision (user, 2026-11-25):**
1. Banking-app links come from the backend, which owns the payee data (R16). The client composes no payment link, and ADR-007's rejection of third-party link services stands.
2. The amount copy action and a 300 px code are added to E02-T07 before its review.

**Outputs:**
- [ADR-009](../adr/009-vietqr-payment-conveniences.md) (APPROVED 2026-11-25; supersedes ADR-007 D3 in part);
- the [Storefront SAD](02-1_SAD_Storefront.md) §4 J6, §7, §9 (changes APPROVED 2026-11-25);
- the plan below. This proposal produces one new task, so its plan lives here (RULES §8);
- [Epic 02](../tasks/02-buyer-journey.md), with E02-T07 amended and E02-T19 added;
- backend request: R16 `MARKET-REQ-2026-11-25-banking-app-links.md`, **deferred** by backend ADR-061 (2026-11-25: no `bankApps` in phase 1; third-party link services rejected). R13 was accepted by backend ADR-060.

**Input file status:** kept in `.rules/input/`. ADR-009, its plan (below), the SAD changes, and the epic change were approved on 2026-11-25 (RULES §12 a), and this summary records the mapping (b). Removed 2026-11-25 after the user confirmed (c); readable at `git show c0b7f5a:.rules/input/VietQR_DeepLink_Integration.md`.

## Mapping

| Proposal section | Disposition | Where |
|---|---|---|
| §1 Direct, un-escrowed payment | **Adopted** (already backend ADR-047 D7, ADR-001 D8). | — |
| §1.1 The client retrieves merchant bank metadata | **Changed.** The client shows the payee only from the backend's instructions (R13), and keeps it in the query cache. | ADR-007 D7; ADR-009 D6 |
| §1.3 The client compiles the QR image URL and the deep link | **Rejected.** The backend builds the payload (backend ADR-047 D7); third parties would receive payee data. | ADR-009 D1, D5 |
| §2 `vietqr.io` image generator, templates, parameters | **Rejected.** The client draws the backend's payload (ADR-007 D2). | ADR-009 D5 |
| §2.3 Diacritic removal, 25-character note, amount parsing | **Rejected on the client.** The reference is shown as received, and the backend states its limits (R13 question 2). The amount comes as whole VND from the backend. | ADR-009 D5; R13 |
| §3 `dl.vietqr.io/pay` deep links | **Changed.** Requested from the backend as `bankApps` (user). | ADR-009 D1, D3; R16; E02-T19 |
| §3.3 Bank slug registry; §4 tier matrix | **Rejected.** Unverified, and it changes outside our control. The backend reports `fillsForm` per app. | ADR-009 D5; R16 |
| §5.1 Desktop: QR at least 300×300 px | **Adopted.** 300 px, or the full column on narrower screens. | ADR-009 D2; E02-T07 |
| §5.1 Desktop: copy account and note with a toast | **Adopted with changes.** Already in E02-T07, with a polite live region instead of a toast. | ADR-007 D4 |
| §5.1 Mobile: grid of bank icons | **Changed.** Text buttons with bank names from `bankApps`; no logos (trademarks). | ADR-009 D3; E02-T19 |
| §5.1 Mobile: QR card below the bank buttons | **Adopted** (with E02-T19). | ADR-009 D3 |
| §5.2 Copy the account number and the note | **Adopted** (E02-T07). The note is copied as received, not sanitized. | ADR-007 D3, D4 |
| §5.2 Copy the amount | **Adopted.** Displays "45.000 ₫" and copies `45000`. | ADR-009 D2; E02-T07 |
| §6 In-app browsers: user-agent detection and a banner | **Adopted with changes.** A hint only, and only when a banking-app button is shown. | ADR-009 D4; E02-T19 |
| §6.2.3 Save the QR image | **Adopted** (E02-T07 "Lưu ảnh mã QR", PNG through `toBlob`). | ADR-007 D4 |
| English UI strings | **Changed.** Vietnamese (RULES §9). | ADR-009 D3, D4 |

## Plan

- **Scope:** the banking-app buttons and the in-app browser hint on `/orders/{orderId}/payment` (`buyer-web`). The Mini App follows with E02-T09.
- **Dependencies:**
  - R13 and R16 accepted;
  - backend E07-T18 and E08-T15 built, or a provisional mock of the accepted shape until then (RULES §3);
  - E02-T07 approved.
- **Tasks:**
  - E02-T07 (amended, done 2026-11-25): amount copy, 300 px code (ADR-009 D2).
  - E02-T19: banking-app buttons and the in-app browser hint (ADR-009 D3, D4). **Deferred (2026-11-26)** with backend ADR-061, until its revisit condition (D4) is met. It stays a checklist line in Epic 02.
- **Gates:**
  - unit tests for the button wording by `fillsForm`, and for the hint only with a button and a known in-app user agent;
  - a browser check that no URL is composed on the client (every link equals a `bankApps[].url`);
  - 360 px and desktop, axe clean;
  - `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, `test:e2e`.

## Facts Checked Against the Sources (2026-11-25)

- **The payload:** Payment builds the NAPAS VietQR payload from the payee account, the total, and the display ID (backend ADR-047 D7; E07-T18). The storefront draws it unchanged (ADR-007 D2).
- **Third parties:** `vietqr.io` and `dl.vietqr.io` are external services. No backend record mentions them. ADR-007 §3 rejected third-party QR and link services from the client.
- **Payment instructions:** no documented fields (E08-T15). R13 (2026-11-24) asks for them and is pending.
- **This repository (E02-T07, `018116d`):** the code was at most 256 px; copy existed for the account number and the reference; "Lưu ảnh mã QR" used `canvas.toBlob`; there was no amount copy.
