# IAM Sign-In Paths Input Processing Summary

**Source:** `/contracts/market-notes/` (kept there): `MARKET-DECISION-2026-12-04-b1-b3-info.md`, `MARKET-DECISION-2026-12-04-cutover-signin-paths.md`, `IAM-NOTE-2026-12-04-cutover-rehearsal-checklist.md`, `IAM-NOTE-2026-12-05-mini-app-token-exchange.md`.
**Processed:** 2026-12-04, per RULES §6–§8 (autopilot run 39). The plan is the "Plan" section below (three small tasks, so no separate plan file).
**Decision:** the user's Q2, Q3a, Q3b; B1 (rehearse on `mnd-dev`) and B3 (VietQR + cash) are information.
**Outputs:**
- [ADR-036](../adr/036-iam-sign-in-paths.md) (APPROVED, autopilot);
- the [Storefront SAD](02-1_SAD_Storefront.md) (no change: sign-in flow stays as written while the switch is OFF);
- [Epic 14](../tasks/14-iam-sign-in-cutover.md), E14-T01..T03;
- backend requests: none (IAM token exchange already exists).

**Input file status:** the notes are in `/contracts/market-notes/`, not `.rules/input/`; they stay there.

## Plan
E14-T01 (Mini App) and E14-T02 (web) are independent; both share `resolveIamSignInConfig` and `completeIamSignIn` in shared-logic. E14-T03 (operator settings, device check) follows the rehearsal. Gate to leave: the switch OFF leaves every existing test passing; ON is covered by new tests; real devices are host-only.

## Mapping

| Proposal section | Disposition | Where |
|---|---|---|
| B1 rehearse on `mnd-dev` | **Adopted (information).** The switch stays OFF until it passes. | ADR-036 D1 |
| B3 payment stays VietQR + cash | **Information, no change.** | none |
| Q3a Mini App calls IAM directly | **Adopted.** | ADR-036 D2, D3; E14-T01 |
| Q3b web uses the IAM access token | **Adopted.** | ADR-036 D4; E14-T02 |
| Q2 self-registration for buyer clients | **Adopted as operator setting.** | ADR-036 D5; epic 14 table |
| Checklist 10.3, 10.4 | **Adopted.** | Epic 14 operator table; E14-T03 |
| Client id `market-mini-app` | **Confirmed** by user decision 2026-12-05 (batch), item 7. | `DEFAULT_MINI_APP_CLIENT_ID` |
| Mini App `Origin` for CORS | **Open**, device check. | E14-T03 |
| Identity-link routes at IAM (Q8) | **Deferred** to the cutover. | ADR-036 §2 |

## Facts Checked Against the Sources (2026-12-04)

- The exchange request, response and errors were taken from the IAM note; no IAM code is readable from here beyond the notes, so the field names are unverified against a running IAM.
- Today's Mini App sign-in (`/auth/zalo-mini-app`) and web sign-in (`/auth/login`) are in `packages/shared-logic/src/auth/`; both are unchanged when the switch is OFF.
- IAM access token lifetime is 15 minutes, the same as the Mini App renewal interval (13 minutes).

## Run 41 intake (2026-12-05): stack, ADR-103, lifetimes

**Source:** `.rules/input/MARKET-DECISION-2026-12-05-stack-apply-adr103-lifetimes.md` (copy; the original stays in `/contracts/market-notes/`). Kept in `.rules/input/` until the user confirms removal (RULES §12 step 3).

| Item | Disposition | Where |
|---|---|---|
| 10 ADR-037 (D7 `429`/`503` retry after 30 s; D8 best-effort revoke at `<issuer>/oauth2/revoke`, no `/connect/logout`; lifetimes access 10 min, refresh idle 8 h, absolute 7 d) | **Confirmed**, user decision 2026-12-05 (stack/ADR-103). Marker replaced. | ADR-037 (Lifetimes line); IAM note (Lifetimes heading) |
| 3 Client id `market-web` | **Confirmed.** | ADR-036 D2 |
| 5–7 Store ADR-103 self-delivery (also on non-stall carts); clients read `GET /carts/{id}/shipping`, the synthetic snapshot entry is gone | **Information.** Checked: no code reads a synthetic self-delivery snapshot entry; clients read `fulfillment.fee` and the cart totals' `shipping`. Moving to `GET /carts/{id}/shipping` is a backlog item (not built). | `tasks/README.md` (backlog note) |
| Host: mnd-dev IAM rehearsal layer applied; buyer-web built with `VITE_IAM_SIGN_IN` from `MARKET_IAM_SIGN_IN`, issuer `https://iam.mnd.localhost:8443`, client `market-web` | **Information.** | none |
