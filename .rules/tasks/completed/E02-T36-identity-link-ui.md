# E02-T36 Identity link UI (Zalo Mini App)

## Metadata
- **Owner:** not assigned, and Claude Code (autopilot run 3, 2026-12-02)
- **Branch:** sandbox/main
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-014](../../adr/014-zalo-identity-link-ui.md) D1–D9; [ADR-012](../../adr/012-zalo-mini-app-sign-in.md) D2–D5; [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §4 J8
- **Backend Contracts:** [IAM SAD](../../backend-api/specs/02-1_SAD_IAM_Management.md) §16; backend E02-T26 (built, not deployed to mnd-dev); R24 `MARKET-REQ-2026-12-02-identity-link-refusal-reasons.md` (pending, non-blocking)
- **Prerequisites:** E02-T09, E02-T32 (approved)
- **Status:** approved (autopilot, 2026-12-02)

## Objective
When the Mini App sign-in returns `accountLinkAvailable=true`, offer the buyer to link it to their existing account: fresh phone token, request the code, enter it, complete, sign in again (E02-T09 flow). Owning layers: `shared-logic` `auth/identity-link.js` and the auth mock, `ui` `IdentityLink`, `buyer-zalo-app` `SignInPage`. Excluded: `buyer-web`, an account-menu entry, changing the phone, a real Zalo client and the live backend (host-only).

## Acceptance Criteria
- [x] Request, complete and sign-in-again work against the mock aligned to the built contract; the buyer lands signed in as the existing account (tests)
- [x] Declining the offer, a declined phone consent, and every failed request keep the Zalo-only session (tests)
- [x] Each refusal has its own message: `404`, `401`, `400` invalid phone token, `409` (role, not Zalo-only, no holder, target linked, phone changed, unavailable, code used), `429`, `503`, `400` wrong code, `410` expired (tests)
- [x] OTP screen: masked phone, resend disabled for 60 s, expiry and 3 wrong codes ask for a new code (tests)
- [x] axe checks in the component and page tests (no violations); web is out of scope
- [ ] A browser check at phone width and a real Zalo client: HOST-ONLY (no browser or Zalo in the sandbox), not done
- [x] `yarn lint`, `yarn check:deps`, `yarn test`, `yarn build` pass
- [x] No token, code or phone stored or logged; the only kept value stays the device token

## Implementation Steps
- [x] Read the built controller and services, IAM SAD §16, ADR-012
- [x] Mock, `identity-link.js`, `IdentityLink` component, page glue, tests; docs

## Session Notes & Progress Ledger
### 2026-12-02 (Session 1, autopilot run 3)
- **Startup statement:** Charter anchor: the Mini App buyer can move from a Zalo-only sign-in to their existing account (ADR-014 D1, the user's decision of 2026-12-02). Roadmap position: Epic 02, a Phase C follow-up after E02-T09 and E02-T32 (approved). Immediate action: E02-T36, write the mock of the built contract, then `identity-link.js`, the `IdentityLink` component, the page glue.
- **Verified:** `yarn lint` clean; `yarn check:deps` "Dependency direction OK"; `yarn vitest run --maxWorkers=2` 555 passed (new: 19 in `identity-link.test.js`, 11 in `IdentityLink.test.jsx`, 5 new and 1 replaced in `SignIn.test.jsx`); `yarn build` succeeded (MemAvailable 5.8 GiB before the full run).
- **Skipped (host-only):** a real Zalo client (consent prompt, `getPhoneToken`), the live mnd-dev backend (E02-T26 is built but not deployed; OTP delivery, the real `409` messages), a browser check at phone width.
- **References Consulted:** backend `E02-T26-identity-link-otp.md`, IAM SAD §16, `IdentityLinkController`, `IdentityLinkService`, `OtpChallengeService` (limits: 6 digits, 5 min, 3 attempts, 60 s cooldown; `400` wrong code, `409` used, `410` expired, `429`), `/contracts/backend-notes/2026-12-01-store-api-storefront-contracts.md`, ADR-012.
- **Changes:** ADR-014; `auth.mock.js` (built contract; sentinels `zat_linkoff`, `zat_otpdown`, `zat_role`, `MOCK_LINKED_ZALO_PHONE_TOKEN`, `MOCK_LINK_CODE`); `auth/identity-link.js`; `ui` `IdentityLink` and `_identity-link.scss`; `SignInPage.jsx` (the old "phone belongs to another account" notice is replaced by the offer); SAD J8, INDEX, QUICK-REFERENCE, README, epic.
- **Blockers/Decisions:** R24 written (refusal `reason`s; the built `409`s differ only by message, so a provisional message matcher exists, and an unknown message degrades to a generic text). ASSUMPTIONS (needs user confirmation), all in ADR-014: D2 the offer appears only on the post-sign-in screen; D3 dismissal is not stored and re-offers on the next sign-in that returns the flag; D5 client-side counts mirror the backend's 5 minutes and 3 attempts; D6 resend is manual, after 60 s, with a new consent. Also: the second sign-in needs a second phone consent (the account has a verified phone and the device token was revoked).
- **Next:** none for this task. Deploying the backend to mnd-dev and a real-device check of the flow remain host-only.
