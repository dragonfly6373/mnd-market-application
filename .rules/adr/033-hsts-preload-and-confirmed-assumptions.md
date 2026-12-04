# ADR-033: HSTS `preload` and Assumptions Confirmed by User Decision 2026-12-04

**Status:** APPROVED (autopilot, 2026-12-04, run 33). The decisions are the user's (`/contracts/market-notes/DECISION-2026-12-04-final-batch-s3c-inventory-assumptions.md`).
**Date:** 2026-12-04
**Supersedes in part:** [ADR-022](022-web-csp-and-transport-headers.md) §2 item 1 (HSTS value) and D4 (the HSTS value); ADR-022 §2 items 2–6 are confirmed as written. ADR-022 stays unchanged (RULES §10).

## 1. Decisions

| # | Decision |
|---|---|
| D1 | **HSTS value.** `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` (CHANGE: `preload` added). Still sent only for a TLS request (ADR-022 D4). Delivered in `apps/buyer-web/nginx/default.conf.template` and checked by `build/csp.test.js`. |
| D2 | **Edge enforcement.** HSTS and a strict Content-Security-Policy are also enforced at the API Gateway / Nginx reverse proxy edge (host configuration, not in this repository). |
| D3 | **Confirmed ADR-022 assumptions:** the CSP list, `form-action 'self'`, the `Permissions-Policy` list, no CSP reporting (D7), the Zalo host CSP (D6) and no COOP/COEP are confirmed by user decision 2026-12-04. |
| D4 | **Confirmed elsewhere:** the first-paint content-shift tolerance 0.001 (`e2e/first-paint.spec.js`, run 29); the one extra tap at a stall with a non-zero fee (ADR-032 D3); the payment choice is not persisted across reloads (run 32). |

## 2. CAUTION (recorded for the user)

`preload` only takes effect after the domain is submitted to the browser preload list. Removal from the list is slow and hard to undo. Every subdomain must serve HTTPS before submission.

## 3. Phase 2 deferrals

Non-stall carrier logistics, the loyalty points engine and versioned exchanges/claims move to phase 2. Phase 1 is local residential market commerce (self-delivery with a flat fee, stall pickup, wallet credit, direct QR or cash).

## 4. Tasks authorized

None. E02-T08 host run: on physical Zalo hardware right after the host Zalo App Secret Key rotation.
