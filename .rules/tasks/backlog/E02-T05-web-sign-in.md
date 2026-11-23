# E02-T05 Web Google Sign-In (J8 Web)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** not assigned
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md)
- **Specs & ADRs:** [ADR-001](../../adr/001-storefront-architecture.md) D7; [ADR-003](../../adr/003-backend-storefront-contracts.md) D4; [SAD](../../specs/02-1_SAD_Storefront.md) §4 J8, §5.1, §12
- **Backend Contracts:** Backend OIDC sign-in with self-registration ([backend ADR-049](../../backend-api/adr/049-buyer-self-registration-zalo-mini-app-sign-in.md) D1, E02-T24 built); `POST /me/customer` (D5, E06-T13 in progress); guest cart claim (backend E07-T05); [IAM SAD §16](../../backend-api/specs/02-1_SAD_IAM_Management.md)
- **Prerequisites:** E02-T13 (may run alongside E02-T01..T04)
- **Status:** backlog

## Objective
`buyer-web` Google sign-in through the backend OIDC flow: started at checkout and from a header entry; session token in memory only (`useSessionStore`); after sign-in `POST /me/customer` once and claim the guest cart; sign-out and session expiry (`expireSession`). Decide and document which login states besides success are supported (read IAM SAD §16); others show an explanation. Excludes the Mini App (E02-T09).

## Acceptance Criteria
- [ ] No token in storage, URL after redirect, or logs (tests inspect storage and the console)
- [ ] A 401 for the current token expires the session and returns to a signed-out state without losing the guest cart
- [ ] Login states not supported show an explanation; the decision is recorded in SAD §4
- [ ] axe clean; 360 px
- [ ] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and the touched apps' `test:e2e` pass
- [ ] No secret, token, phone number, Zalo user ID, or other personal data in code, config, bundles, logs, or storage beyond ADR-003 and SAD §12

## Implementation Steps
- [ ] Read the cited ADR decisions, SAD sections, and backend contracts (check the backend task status at activation)
- [ ] State a local hypothesis and a discriminating check
- [ ] Implement the smallest slice and run focused validation
- [ ] Run the required gates; record conventions in the SAD if later tasks depend on them

## Session Notes & Progress Ledger
_No sessions yet._
