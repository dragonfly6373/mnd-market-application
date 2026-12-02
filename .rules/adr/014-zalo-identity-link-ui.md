# ADR-014: Zalo Identity Link in the Mini App

**Status:** APPROVED (autopilot, 2026-12-02). D1 is the user's decision; D2–D9 are autopilot design choices, and the product choices among them are marked ASSUMPTION (needs user confirmation).
**Date:** 2026-12-02
**Scope:** The `buyer-zalo-app` flow that links a Zalo sign-in to the existing account that holds the buyer's phone. It supersedes in part [ADR-012](012-zalo-mini-app-sign-in.md) D5 (the `accountLinkAvailable=true` notice "linking comes later") and its deferred bullet "The identity link and phone change" (the link only; the phone change stays deferred).
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J8
**Related ADRs:** ADR-012 D2–D5; [ADR-003](003-backend-storefront-contracts.md) D4
**Backend records relied on:** [IAM SAD](../backend-api/specs/02-1_SAD_IAM_Management.md) §16 "Identity link"; [backend ADR-049](../backend-api/adr/049-buyer-self-registration-zalo-mini-app-sign-in.md) D4; [backend ADR-068](../backend-api/adr/068-zalo-mini-app-session-bearer.md); backend E02-T26 (built, not deployed to mnd-dev). Request: `MARKET-REQ-2026-12-02-identity-link-refusal-reasons.md` (R24, answered by backend ADR-071).
**Task:** [E02-T36](../tasks/completed/E02-T36-identity-link-ui.md)

---

## 1. Problem

When a Zalo buyer shares a phone that another account already holds, `POST /auth/zalo-mini-app` signs them in as a Zalo-only identity with `accountLinkAvailable=true` (ADR-012 D5). ADR-012 only told them the link would come later. Backend E02-T26 now builds it: `POST /auth/identity-link` `{accessToken, phoneToken}` sends a six-digit code (5 minutes, 3 attempts, 60 s resend cooldown) to the existing account's phone and returns `{challengeId, maskedPhone, expiresAt}`; `POST /auth/identity-link/completion` `{challengeId, code}` links, ends the Zalo session and returns `{authIdentityId, signInAgain: true}`.

## 2. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | Build the link UI now | **User, 2026-12-02:** build the storefront UI for the identity link. This is the "later storefront task" of ADR-012. |
| D2 | Where the offer appears | On the sign-in result screen that today shows the "phone belongs to another account" notice (ADR-012 D5), and nowhere else. **ASSUMPTION (needs user confirmation):** no account-menu entry, and no offer on later sign-ins (the backend sets `accountLinkAvailable` only on a request that carries the phone token). |
| D3 | Dismissal | "Để sau" keeps the buyer signed in as the Zalo-only identity and continues to the page they came from. Nothing is stored; the offer comes back the next time a sign-in returns `accountLinkAvailable=true` (after sign-out and a new phone consent). **ASSUMPTION (needs user confirmation).** |
| D4 | Phone proof | Requesting the code asks Zalo for a fresh phone token through the existing consent path (`getPhoneToken()`) and a fresh access token. A declined consent ends the attempt with a message; the buyer stays signed in. A phone token is single use, so the previous one is never reused or kept. |
| D5 | Code entry | The buyer sees the masked phone the backend returns (`maskedPhone`, already masked) and types the code. The code is never stored or logged. Wrong code: the field stays, an error is shown, and after 3 wrong codes in a row the client asks for a new code (the backend's own limit; it cannot tell the cases apart). Expired (`410`, or `expiresAt` passed): ask for a new code. **ASSUMPTION (needs user confirmation):** these counts and limits mirror the backend's 5 minutes and 3 attempts. |
| D6 | Resend | "Gửi lại mã" is disabled for 60 seconds after each request (the backend's cooldown) and runs the D4 path again, with a new consent. `429` is shown as "wait a moment". **ASSUMPTION (needs user confirmation):** no automatic resend and no limit counter beyond the backend's. |
| D7 | After success | The old session is dead (`signInAgain: true`). The client signs the session out locally, forgets the kept device token (the backend revoked its devices), and signs in again through the ADR-012 flow with a fresh phone consent, because the existing account has a verified phone and a new device needs the phone proof. If that second sign-in fails, the buyer sees that the accounts are linked and a "Đăng nhập lại" button. The guest cart claim happens in the normal sign-in path. |
| D8 | Refusals | Each gets its own Vietnamese message and a safe next step (see the brief). The buyer stays signed in as the Zalo-only identity after every failure except a `401` (session ended; the silent renewal of ADR-012 D4 applies). |
| D9 | Reading refusals | The client reads the built `reason` (backend ADR-071; R24 answered, E02-T38) and nothing else: no English-message matching. An unknown or missing reason gets the generic text. Mocks follow the built contract. (Originally a provisional message fallback until R24; removed by E02-T38.) |

## 3. Deferred and Rejected

- **Deferred:** an account-menu entry to link later; changing the account phone (ADR-012 deferral stands); linking on `buyer-web` (a web sign-in is OIDC; the backend route is for a Zalo session).
- **Rejected:** keeping the phone token to reuse it; automatic linking (the backend forbids it).

## 4. Tasks Authorized

[E02-T36](../tasks/completed/E02-T36-identity-link-ui.md).
