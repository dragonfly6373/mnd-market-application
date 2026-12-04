# E12-T03 Buyer Contact Phones

## Metadata
- **Owner:** not assigned and autopilot agent (run 34)
- **Branch:** sandbox/main
- **Parent Epic:** [12-unparked-buyer-features.md](../12-unparked-buyer-features.md); master index [README](../README.md)
- **Specs & ADRs:** [ADR-034](../../adr/034-unparked-buyer-features.md) D3; Storefront SAD §4 J12; ADR-014 (code entry limits)
- **Backend Contracts:** store E06-T09 (`CustomerContactPhoneController`, `CustomerContactPhoneService`, user decision S7: C2 max 2 per type and one primary, C3 unverified saved and flagged, C4 no step-up); IAM SAD §9.1 (`POST /auth/phone-verification`, `…/completion`, kind `CONTACT`); backend ADR-071 D3 (OTP reasons)
- **Prerequisites:** E12-T02 (account page)
- **Status:** approved (autopilot, 2026-12-04, run 34)

## Objective
`/account/contact-phones` in both apps: list per type (emergency, notification), add, edit, set primary, delete (confirmed), unverified badge, verify by the code Zalo sends, linked to the contact through the store's link route. Exclusions: sending to these numbers (store E15), non-VN numbers, staff views.

## Acceptance Criteria
- [x] The limit of two per type and the one primary come from the store: the third create `409` reads as "limit"; the add button hides at two only as a hint. The store sends no `reason` on these refusals, so refusals are read by status and action (`contactPhoneProblem`).
- [x] A saved number is sent as +84 (`normalizeVnMobile`, the same rule as IAM `PhoneNumbers`), shown as `+84 912 345 678`; the form checks name and number first.
- [x] "Chưa xác minh" / "Đã xác minh" badge; the code step handles wrong code (3 tries), `410` expired, `409` replay, `429`, `503`; the resend waits 60 s (reusing the code constants of `IdentityLink`).
- [x] Both apps; phone width 360 px e2e listed (web 4 = 2 specs × 2 projects, Zalo 2); host e2e PENDING.
- [x] Lint, check:deps, touched vitest files (72 tests in 10 files), build, `playwright --list`.
- [x] Numbers, names and codes are in the query cache or the form only; the cache is dropped with the session (`useAccountCacheReset`, which also drops the wallet balance); never logged or stored.

## Implementation Steps
- [x] Read the store controller, service, DTOs, IAM `PhoneVerificationController`, `PhoneNumbers`.
- [x] `contact-phones.js`, mock `contact-phones.mock.js`, tests; `ContactPhones.jsx`, styles; `ContactPhonesPage`, routes, account page link in both apps.

## Session Notes & Progress Ledger
### 2026-12-04 (Session 1, run 34)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn build` OK; vitest (`--maxWorkers=2`): `contact-phones.test.js` 12, both `ContactPhones.test.jsx` 14, plus wallet, mocks, styles, app shell, Account tests: 72 passed in 10 files; `playwright test --list account`: web 4, Zalo 2. e2e not run (host only). Full suite: not run (scoped per testing plan).
- **References Consulted:** store `CustomerContactPhoneController`, `CustomerContactPhoneService`, `CustomerContactPhoneRequest`, `CustomerContactPhoneResponse`; IAM `PhoneVerificationController`, `PhoneVerificationService`, `PhoneNumbers`; IAM SAD §9.1; E06-T09 brief.
- **Changes:** `packages/shared-logic/src/contact-phones/`, `mocks/contact-phones.mock.js`, `packages/ui/src/components/ContactPhones.jsx`, `_contact-phones.scss`, both apps' page, routes, layout (cache reset), account page link, e2e `account.spec.js`.
- **Blockers/Decisions:** ASSUMPTIONs (need user confirmation): (1) the verification routes `/auth/phone-verification*` are reachable with the storefront session on the same API base, as `/auth/identity-link*` is (the route matrix lists them as IAM_AUTHENTICATED; not seen against a deployed gateway); (2) the completion route carries `invalidCode` / `codeExpired` like the identity link (ADR-071 D3 says the shared verification does; the status codes alone are read when a reason is missing: `400` wrong, `410` expired, `409` replay); (3) a contact's verification is re-linked with the store's link route right after the code, never by saving the number again; (4) only Vietnamese mobiles (IAM verifies nothing else), so a non-VN number is refused in the form. No MARKET-REQ needed. The store has no "who is the buyer's customer" read besides `POST /me/customer`, which the client already uses.
- **Next:** E12-T04.

### 2026-12-04 (Session 2, run 35): host e2e evidence
- **Verified (orchestrator, host):** FULL gate at `113341f`: vitest 1125/1125; scoped re-gate at `00178d6`: buyer-web e2e 12/12, Zalo e2e 24/24 (logs `logs/host-gate-market-full-113341f.log`, `logs/host-gate-market-scoped-00178d6.log`). The host e2e found two real bugs and one spec issue, fixed by the orchestrator: `113341f` (set-primary aria-label now starts with its visible text, `Đặt làm số chính: <name>`, axe label-content-name-mismatch; Zalo specs' `getByText('Tài khoản')` also matched the new "Tài khoản của tôi" menu item, so such locators are now `{ exact: true }`) and `00178d6` (`.order-returns__status--received` text now `--color-primary-strong`, axe color-contrast).
- **Next:** none for this task (approved).
