# ADR-012: Zalo Mini App Sign-In: Header and Checkout, Phone Once per Device

**Status:** APPROVED (2026-11-27). The user approved the record the same day ("Approve"). The user chose D1 and D2 ("offer sign-in in the header and enforce it at checkout"; "the phone only the first time") and D3 ("Zalo storage" for the device token) on 2026-11-27, during E02-T09's activation.
**Date:** 2026-11-27
**Scope:** When and how the `buyer-zalo-app` signs a buyer in (J8 in Zalo), when it asks for the Zalo phone, and where it keeps the backend's device token. Supersedes in part [ADR-003](003-backend-storefront-contracts.md) D4 (Mini App: the phone asked "in the same step" at every sign-in) and, for this one token in the Mini App only, [ADR-001](001-storefront-architecture.md) D7 and [ADR-004](004-web-sign-in-session.md) D4 (tokens in memory only; the device token neither sent nor kept).
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §3, §4 J5, J8, §5, §12
**Related ADRs:** ADR-003 D4; ADR-004 D4, D5, D7; [ADR-005](005-cart-client-contract.md) D5; [ADR-006](006-checkout-client-flow.md) D5
**Backend records relied on:** [IAM SAD](../backend-api/specs/02-1_SAD_IAM_Management.md) §9, the new-device login rules, §16; [backend ADR-049](../backend-api/adr/049-buyer-self-registration-zalo-mini-app-sign-in.md) D2, D3; [Zalo Mini App platform reference](../backend-api/specs/E02-T25_Zalo_Mini_App_Platform_Reference.md) §2, §3. Backend E02-T25 is **not built**; R20 (`MARKET-REQ-2026-11-27-zalo-mini-app-session-bearer.md`) asks how the bearer and the device token are returned.
**Task:** [E02-T09](../tasks/completed/E02-T09-zalo-sign-in-checkout.md)

---

## 1. Problem

ADR-003 D4 asks for `getAccessToken()` and `getPhoneNumber()` together at every Mini App sign-in. The user wants the phone asked only on the first sign-in.

Facts from the backend docs (2026-11-27):
- After an identity has a verified account phone, a sign-in from a device that is not trusted returns `DEVICE_VERIFICATION_PENDING` (an OTP to the account phone, which the storefront does not offer). A request whose `phoneToken` matches the account phone passes that check (backend ADR-049 D3).
- A device is trusted through a `deviceToken` returned once, trusted for 30 days, sliding on use, at most 20 per identity.
- An IAM session lasts 15 minutes (`IAM_SESSION_TTL`); the Mini App renews it by calling `/auth/zalo-mini-app` again with a fresh access token (ADR-003 D4).
- The docs do not say whether an `AUTHENTICATED` response without a verified phone carries a `sessionToken` (R20).

So without a kept device token, every sign-in and every renewal of a buyer with a phone would need the phone again.

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Where sign-in is offered | **In the Mini App header, and enforced at checkout** (user, 2026-11-27). The header shows "Đăng nhập" signed out and the account menu signed in, as on the web (E02-T05). Checkout's `403 signInRequired` (ADR-006 D5) opens the same sign-in, inside the Mini App, and returns to the filled form; the buyer confirms again. Browsing and the cart stay anonymous. |
| D2 | When the phone is asked | **Only when this device has no trusted device token** (user, 2026-11-27: "only the first time, or when linking or updating"). With a kept token, sign-in sends `{accessToken, deviceToken}` and asks nothing. Without one, the sign-in screen asks for the phone (`getPhoneNumber()`, Zalo's consent) and sends `{accessToken, phoneToken}`. If the backend answers `DEVICE_VERIFICATION_PENDING` (the kept token expired or was revoked), the client forgets the token and asks for the phone once more. Declining the consent signs in without the phone; that buyer is not asked again on this device. `400 invalidPhoneToken` asks once more or continues without the phone. Linking (backend E02-T26) and changing the phone are later tasks; they ask for it then. |
| D3 | The device token | **Kept in Zalo's native storage, in the Mini App only** (user, 2026-11-27), under one key, as the opaque string the backend returned, and replaced when a response returns a new one. Sent only in the body of `POST /auth/zalo-mini-app`. Deleted on sign-out and when the backend refuses it. Never logged, never in a URL, a query key, or the web app. The session token, the Zalo access token, and the phone token stay in memory only, or are not kept at all (ADR-001 D7 unchanged for them). |
| D4 | Renewal | Before the session's 15 minutes run out, or on a `401` from a protected route, the Mini App calls `/auth/zalo-mini-app` again with a fresh `getAccessToken()` and the kept device token, without any prompt. A renewal that would need the phone ends the session instead; the buyer signs in again from the header or at checkout. |
| D5 | Outcomes | `AUTHENTICATED` → the session (the bearer per R20; until answered, the response's `sessionToken`), then `POST /me/customer` and the guest cart claim (ADR-005 D5). `accountLinkAvailable=true` → a notice that the phone belongs to another account and linking comes later; the buyer stays signed in. `MFA_PENDING`, and `DEVICE_VERIFICATION_PENDING` after the phone was declined, → an explanation and stop (as the web, ADR-003 D4). `503` → "Zalo chưa phản hồi" with a retry. The Vietnamese copy is settled in the task. |

## 3. Deferred or Rejected

- **Asking for the phone at every sign-in** (ADR-003 D4 as written). Rejected by the user.
- **Keeping the device token in memory only** (the phone once per app launch). Rejected by the user: it falls short of "only the first time".
- **Keeping the session token.** Rejected: it stays in memory (ADR-001 D7).
- **The identity link and phone change.** Deferred to backend E02-T26 and a later storefront task.

## 4. Consequences

- `platform/zalo.js` binds `getAccessToken()`, `getPhoneNumber()`, and the device-token storage; shared-logic gains a Zalo sign-in completion beside `completeSignIn`.
- The storefront mock gains a provisional `POST /auth/zalo-mini-app`, shaped like IAM SAD §16 and R20's example.
- SAD §12 lists the device token as the one credential the Mini App keeps on the device.
- Delivered by E02-T09; the live check waits for backend E02-T25 and R20.
