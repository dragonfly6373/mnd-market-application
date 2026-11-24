# ADR-004: Web Sign-In Through the Backend's OIDC Issuer, With an In-Memory Session

**Status:** APPROVED (2026-11-23). The user answered the four activation questions of E02-T05 on 2026-11-23 (login states, device token, redirect state, cart claim), and approved this record as written the same day.
**Date:** 2026-11-23
**Scope:** How `buyer-web` signs a buyer in, which backend login outcomes it handles, what is kept where, and how the session ends. It adds a library (`oidc-client-ts`), allows one narrow browser-storage use that the [Storefront SAD](../specs/02-1_SAD_Storefront.md) §12 does not list, and moves the guest cart claim from E02-T05 to E02-T04. The Zalo Mini App sign-in (E02-T09) is out of scope except for the shared part (D6).
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J8, §5.1, §12
**Related ADRs:** [ADR-001](001-storefront-architecture.md) D7, D13; [ADR-003](003-backend-storefront-contracts.md) D4
**Backend records relied on:** [backend ADR-047](../backend-api/adr/047-local-market-residential-mvp.md) D16; [backend ADR-049](../backend-api/adr/049-buyer-self-registration-zalo-mini-app-sign-in.md) D1, D5; [IAM SAD](../backend-api/specs/02-1_SAD_IAM_Management.md) §9, §13, §16; Cart SAD (guest claim, backend E07-T05)

---

## 1. Problem

ADR-003 D4 says the web asks for Google sign-in at checkout and from the header, and then calls `POST /me/customer`. It does not say how the browser obtains the token, what the client does with each backend login outcome, or where anything is kept.

Facts checked on 2026-11-23 (backend docs, and backend source read-only):

- **One issuer.** The backend accepts ID tokens from a single generic OIDC issuer (`IAM_OIDC_ISSUER_URI`, audience `IAM_OIDC_AUDIENCE`). Google and Facebook are configured *at that provider* (backend ADR-047 D16). Clients must use a maintained OIDC client library, and must not log or persist the token (IAM SAD §9).
- **`POST /auth/login`** takes `{idToken, deviceToken?, deviceLabel?}` and returns `{state, authIdentityId, provider, challengeToken, sessionToken, sessionExpiresAt, deviceToken, phoneVerificationRequired}`:
  - **No verified account phone** (every new Google buyer): `AUTHENTICATED`, `phoneVerificationRequired: true`, and no `sessionToken`. The ID token itself is the bearer for later requests. An unknown device is registered, and its `deviceToken` returned once.
  - **Verified phone, trusted device:** `AUTHENTICATED` with an IAM `sessionToken` and `sessionExpiresAt` (15 minutes by default). The raw ID token is then refused.
  - **Verified phone, new device:** `DEVICE_VERIFICATION_PENDING` with a `challengeToken` for `/auth/device-verification` (an OTP to the phone).
  - **TOTP enabled:** `MFA_PENDING` with a `challengeToken` for `/auth/mfa`.
  - An unknown subject while self-registration is off, or a deleted identity: `401`.
- **Built:** self-registration (backend E02-T24), `POST /me/customer` (E06-T13), the guest cart claim `POST /carts/{cartId}/claim` (E07-T05), which needs the guest cart token and the customer.
- **Ours:** `useSessionStore` (E01-T04) keeps one bearer in memory and expires it on a `401` for that token. The API client sends it with the storefront key (ADR-003 D2). Our cart store keeps no guest cart token yet; carts come with E02-T04. SAD §12 allows only the cluster selection and cart IDs in browser storage.

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | How the browser gets the ID token | **`oidc-client-ts` 3.5.0 (Apache-2.0; one dependency, `jwt-decode`), Authorization Code with PKCE, as a public client, by full-page redirect** (user, 2026-11-23). Scope `openid email`. It lives in `apps/buyer-web/src/platform/` only, because it uses the window and the browser's crypto; `shared-logic` never imports it. The redirect URI is `<origin>/auth/callback`. The page the buyer started from (a same-origin path only) travels in the OIDC request state and is restored after the callback. No Google script, no popup, no refresh token or silent renew. |
| D2 | Configuration | Two public values per environment, from the backend team: `VITE_OIDC_ISSUER` (an `https` URL; `http://localhost` allowed in development) and `VITE_OIDC_CLIENT_ID` (equal to the backend's `IAM_OIDC_AUDIENCE`). They are read by name, like the storefront key. Without both, the storefront still works, and the sign-in entry explains that sign-in is not available in this environment. Neither value is a secret; no client secret exists (ADR-001 D13). The provider must register the redirect URI and allow the token request from the `buyer-web` origin. |
| D3 | Which login outcomes the web handles | **`AUTHENTICATED` only** (user, 2026-11-23). The bearer is `sessionToken` when present, otherwise the ID token. `DEVICE_VERIFICATION_PENDING` and `MFA_PENDING` start no session; the `challengeToken` is dropped, and the buyer reads (in Vietnamese) that this account needs a verification the storefront does not offer yet and can sign in with another account. A `401` from `/auth/login` explains that the account cannot be used here. `phoneVerificationRequired` does not block a buyer. |
| D4 | What is kept, and where | **Tokens and the customer ID in memory only** (`useSessionStore`). **The `deviceToken` is neither stored nor sent** (user, 2026-11-23), so each web sign-in registers a new device row at the backend, and a verified-phone account meets D3's device check every time. **The PKCE verifier, `state` and nonce sit in `sessionStorage` only during the redirect round trip** (user, 2026-11-23): `oidc-client-ts` keeps its request state there, the callback consumes and deletes it, and stale entries are cleared at start-up. The library's user store is in-memory. The callback URL's `code` and `state` are removed from the address bar before anything renders. This is the one exception to SAD §12, which this ADR amends. |
| D5 | Session lifetime | A reload, a new tab, or closing the tab ends the session: the buyer signs in again when needed. A `401` for the current bearer expires the session (`expireSession`), shows that the session ended, and leaves the guest cart IDs untouched. "Đăng xuất" clears the session in memory only; the provider's own session is not ended (deferred). Nothing renews a token. |
| D6 | Customer, and what other code gets | After `AUTHENTICATED`, `shared-logic` calls `POST /me/customer` once and keeps `customerId` in the session store. Sign-in completes only when that call succeeds; a failure keeps the bearer and offers a retry. The platform-neutral part (`/auth/login` handling, D3, D6) lives in `shared-logic`, so the Mini App (E02-T09) reuses it with its own token exchange. Other code reads `status` and `customerId`, and asks for sign-in through one app function that takes the return path (the header now; checkout in E02-T06). |
| D7 | Guest cart claim | **Moved to E02-T04** (user, 2026-11-23), which owns the guest cart tokens. It claims the guest carts it holds when `customerId` becomes available. E02-T05 does no cart call. |
| D8 | What the screen shows | A header entry "Đăng nhập"; when signed in, "Tài khoản" with "Đăng xuất". No name, email, phone, or token is rendered or logged; the ID token's claims are not read by our code. |

## 3. Deferred or Rejected

- **Deferred:**
  - the new-device OTP and TOTP screens (D3);
  - remembering the device (D4);
  - ending the provider session at sign-out (D5);
  - renewing a session without a redirect, which would need refresh tokens or silent renew (D5).
- **Rejected:**
  - Google Identity Services loaded from Google's script host: it talks to Google directly instead of the backend's issuer, and adds a third-party script.
  - A popup flow: phone and in-app browsers block or mishandle popups.
  - Keeping tokens in browser storage (IAM SAD §9; ADR-001 invariants).
  - A hand-written OIDC client (IAM SAD §9 asks for a maintained library).

## 4. Consequences

- **E02-T05** delivers D1–D6 and D8 on `buyer-web`; its brief drops the guest cart claim, and **E02-T04** gains it (D7). The epic lines change to match.
- **Dependency:** `oidc-client-ts` 3.5.0 in `apps/buyer-web` only. The dependency-direction check is unchanged: no package imports it.
- **SAD:** §4 J8 (the handled states and the explanation), §5.1 (session store with `customerId`), §5.4 (the sign-in API), §12 (the PKCE state exception), and the configuration list.
- **`local.env.example`** gains `VITE_OIDC_ISSUER` and `VITE_OIDC_CLIENT_ID`.
- **Backend configuration, not a contract:** the issuer must have a public client with PKCE, the redirect URI registered for each environment, and CORS on its token endpoint for the `buyer-web` origin. Self-registration (`iam.self-registration.enabled`) must be on wherever buyers sign in. These go to the backend team with the environment values, and are checked at E02-T08.
- **Tests** use a mock OIDC issuer in the browser checks; no real provider is called.
- Task IDs: E02-T05 (rescoped), E02-T04 (gains the claim).
