# E01-T03 API Client Package

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 01](../01-monorepo-foundation.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D4, D13; [SAD](../../specs/02-1_SAD_Storefront.md) §9, §10
- **Backend Contracts:** none
- **Prerequisites:** E01-T01
- **Status:** backlog

## Objective
Create `packages/api-client`: a `createApiClient({ baseUrl, fetchImpl, getApiKey, getAccessToken, onUnauthorized })` with `get/post/put/patch/delete`; envelope unwrap of `{ data, meta, errors }` to `{ data, meta }`; one `ApiRequestError` with `kind` from the status (SAD §10), `errors`, and the request ID; `X-API-Key` and bearer injection; refusal to send anything that looks like a secret key; `AbortSignal` support; a mock switch that resolves `*.mock.js` adapters only when an explicit dev flag is set. No React imports. No endpoint functions yet.

## Acceptance Criteria
- [ ] Tests with a stubbed `fetch` cover success, paginated `meta`, each error `kind`, network failure, and abort
- [ ] Tests show `X-API-Key` and `Authorization` are sent when provided and omitted otherwise
- [ ] With the dev flag off, a mock adapter is never used (test)
- [ ] `yarn lint`, `yarn test`, and `yarn build` pass for the touched workspaces
- [ ] No secret, token, phone number, or other personal data in code, config, bundles, or logs (ADR-001 D13)

## Implementation Steps
- [ ] Read the cited ADR decisions and SAD sections
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD or RULES if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
