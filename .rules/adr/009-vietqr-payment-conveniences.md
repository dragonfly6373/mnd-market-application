# ADR-009: VietQR Conveniences Stay on the Backend's Data: Amount Copy, a Larger Code, and Banking-App Links Only from the Backend

**Status:** APPROVED (2026-11-25). On 2026-11-25 the user answered the intake questions on `input/VietQR_DeepLink_Integration.md` (banking-app links requested from the backend; the amount copy and the larger code added to E02-T07 before its review), and approved this record and the SAD changes the same day.
**Date:** 2026-11-25
**Scope:** The payment screen (J6) additions proposed by `input/VietQR_DeepLink_Integration.md`, and the disposition of each section. **Supersedes [ADR-007](007-payment-instructions-client.md) D3 in part** (an amount copy action is added). It also turns ADR-007 §3's deferred "banking-app deep link" into R16.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J6, §7, §9, §12
**Related ADRs:** [ADR-001](001-storefront-architecture.md) D8; [ADR-007](007-payment-instructions-client.md) D2, D3, D4, D7
**Backend records relied on:** [backend ADR-047](../backend-api/adr/047-local-market-residential-mvp.md) D7; backend E07-T18, E08-T15; our R13 (`MARKET-REQ-2026-11-24-payment-instructions-response.md`, pending)

---

## 1. Problem

The input proposes that the client build the payment itself:

- a QR image URL on `vietqr.io` from the merchant's bank metadata;
- banking-app deep links on `dl.vietqr.io`;
- a transfer note it sanitizes itself (diacritics removed, at most 25 characters);
- a bank-logo grid on mobile;
- copy actions with toasts;
- detection of in-app browsers.

Facts checked on 2026-11-25:

- **The payload belongs to the backend.** Payment builds the VietQR payload from the payee account, the total, and the display ID (backend ADR-047 D7). ADR-007 D2 draws it unchanged, and ADR-007 §3 rejected third-party QR image services and link generators because they would receive the payee data.
- **Both proposed hosts are third parties.** `vietqr.io` and `dl.vietqr.io` would receive the account number, the holder name, the amount, and the note for every order, straight from buyers' browsers.
- **The bank "tier" matrix is unverified.** Which apps fill the form and which only open is stated without a source. We cannot check it, and it would change without notice.
- ADR-007 already has copy for the account number and the reference with a polite live-region announcement, "Lưu ảnh mã QR", and a manual fallback. The code is at most 256 px wide (16 rem).

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Banking-app links | **Only from the backend** (user, 2026-11-25), requested as **R16** (`MARKET-REQ-2026-11-25-banking-app-links.md`): an optional `bankApps [{id, name, url, fillsForm}]` in the payment instructions, built by Payment from the same data as the payload. The client never composes a payment link or sends payee data to any host but the backend. **E02-T19**, after R16, E07-T18, and E08-T15. |
| D2 | Amount copy and code size | **Added to E02-T07** (user, 2026-11-25; supersedes ADR-007 D3 in part). The amount is a `CopyValue`: it shows "45.000 ₫" and copies `45000`, the whole number the payload holds. The code is **300 px wide** (18.75 rem), or the full column on a narrower screen. |
| D3 | Banking-app buttons (E02-T19) | They are shown when `bankApps` is not empty, on a touch device, above the code. Each is a text button with the bank's name: "Mở <name>" when it fills the form, else "Mở ứng dụng <name>" with "Dán nội dung chuyển khoản sau khi mở". There are no bank logos (trademarks, no licensed assets). The code and the copy actions stay below. The Mini App opens the links through ZMP (E02-T09). |
| D4 | In-app browsers (E02-T19) | Only together with D3. When a banking-app button is shown and the user agent is a known in-app browser (Zalo, `FBAN`/`FBAV`, Instagram, TikTok), a hint reads "Nếu ứng dụng ngân hàng không mở, hãy mở trang này bằng Safari hoặc Chrome (menu ⋮ → Mở bằng trình duyệt)." The detection is a hint only: no feature is blocked by the user agent. |
| D5 | Rejected parts | The client-built QR image and the `vietqr.io` URL (backend ADR-047 D7; ADR-007 D2). The client-built `dl.vietqr.io` link (D1). Client-side sanitizing of the transfer note: the reference is shown and copied as received (ADR-007 D3), and R13 asks the backend for its length and characters. A client bank registry with `APP_ID` slugs and support tiers (unverified; the backend's list replaces it). Toast notifications: the polite live region stays (ADR-007 D4). `toDataURL()`: the existing PNG save uses `toBlob`. |
| D6 | Personal data | Unchanged from ADR-007 D7. The payee data, the payload, and any `bankApps` URLs stay in the query cache. They are never logged, stored, or put in a URL the client builds. |

## 3. Deferred or Rejected

- **Deferred:** banking-app buttons until R16 is answered and built (E02-T19).
- **Rejected:** see D5.

## 4. Consequences

- **E02-T07** gains D2 before its review (amount copy, 300 px code).
- **E02-T19** is added to Epic 02 (after R16). Its plan is the "Plan" section of [the processing summary](../specs/VIETQR_DEEPLINK_PROCESSING_SUMMARY.md).
- **SAD:** §4 J6, §7, §9 (R16).
- Task IDs: E02-T07 (amended), E02-T19.
