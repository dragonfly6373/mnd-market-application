# Epic 06: Web Image Security Headers

**Status:** COMPLETE (archived 2026-12-03; host e2e of `csp.spec.js` PASSED at 70d60ce (orchestrator, 2026-12-03); the image build stays host-only)
**Phase:** E (security foundation)
**Goal and ownership:** A Content-Security-Policy and transport headers for the `buyer-web` image, with the TLS setup it expects documented. User decision 2026-12-03 (decision 16) unparks Option 1.
**Reading list:** [ADR-022](../../adr/022-web-csp-and-transport-headers.md); [Storefront SAD](../../specs/02-1_SAD_Storefront.md) §2 (container image), §12; [plan](../../plans/csp-and-booking-lifecycle-plan.md); backend ADR-064 D6.
**Prerequisites and boundaries:** Epic 01 (complete). `apps/buyer-web` image only; the Zalo Mini App host's CSP is Zalo's (ADR-022 D6). No backend request.

## Tasks

- [x] E06-T01: CSP and transport headers for the web image, with an e2e that finds no violation. [brief](E06-T01-web-csp-and-transport-headers.md)

## Verification Gates
`yarn lint`, `yarn check:deps`, `yarn vitest run --maxWorkers=2`, `yarn build`, `npx playwright test --list`; the e2e `csp.spec.js` and the image build are host only.

## Notes
- 2026-12-03: epic created by autopilot run 18 from decision 16.
