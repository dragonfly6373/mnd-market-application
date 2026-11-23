# E02-T13 Single Storefront Key and API Base Configuration

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-003](../../adr/003-backend-storefront-contracts.md) D2, D3; [SAD](../../specs/02-1_SAD_Storefront.md) §5.1, §5.4, §9.1, §12
- **Backend Contracts:** [backend ADR-048](../../backend-api/adr/048-market-buyer-storefront-client.md) D2–D4 (approved, not built); R6 `MARKET-REQ-2026-11-23-mini-app-origin.md` (pending)
- **Prerequisites:** Epic 01 complete (E01-T01..T07 approved 2026-11-23)
- **Status:** backlog

## Objective
Replace the per-cluster key with the single storefront key. In `packages/shared-logic`: the cluster store holds `{id, name, salesChannelId, regionId}` (version 2; version 1 data dropped), `getSelectedApiKey` is removed, and `createStorefrontApiClient({ baseUrl, publishableKey, fetchImpl })` sends the configured `pk_` key as `X-API-Key`, with or without a session token. Both apps read `VITE_STOREFRONT_PUBLISHABLE_KEY` and show a configuration error screen (from `@mnd-market/ui`) when it is missing or not `pk_`. `local.env.example` lists the key and documents the Mini App's absolute `VITE_API_BASE_URL`. Excludes the cluster picker (E02-T01).

## Acceptance Criteria
- [ ] Cluster store tests: a valid version 2 cluster persists and rehydrates; version 1 data with a key is dropped; a cluster without `salesChannelId` is refused
- [ ] API client tests: every request carries the configured key, alone and with a bearer token; a non-`pk_` value is refused before any request
- [ ] Both apps show the configuration error screen at 360 px when the key is missing or invalid (unit and e2e), and the shell otherwise
- [ ] No key value is committed; `local.env.example` holds a placeholder, and the key appears in bundles only as configured
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
