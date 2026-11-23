# ADR Index

**Last Updated:** 2026-11-23 (ADR-001 approved; E01-T01 to E01-T04 complete).

Market ADR numbers are local to this repository. Backend records are cited as "backend ADR-NNN" and live in [`../backend-api/adr/INDEX.md`](../backend-api/adr/INDEX.md).

## Catalog

| ADR | Status | Scope | Key decisions | Implementation status |
|---|---|---|---|---|
| [001](001-storefront-architecture.md) Storefront architecture | APPROVED (2026-11-23) | Whole repository | D1 charter; D2 Yarn 1 monorepo with `apps/buyer-web`, `apps/buyer-zalo-app`, `packages/{api-client,shared-logic,styles}`; D4 backend contracts only, `{data, meta, errors}`, `X-API-Key`; D5 backend owns cart and prices; D6 stall-switch confirmation dialog; D7 Google on web, Zalo sign-in requested; D8 `cod` and `vietqr_direct`, QR from backend; D9 Contact via Zalo, no phone number; D10 backend statuses, buyer orders and notifications requested; D11 `at=HH:mm`; D12 Sass modules, self-hosted MDI subset; D13 Zalo secret dev/test only, never in bundles; D14 performance budgets | In progress: E01-T01 (workspace root), E01-T02 (styles, D12 tokens and self-hosted MDI), E01-T03 (api-client, D4 transport and D13 key guard), and E01-T04 (shared-logic, D5 state, D6 switch rule, D11 market time) complete 2026-11-23 |

## Backend Contracts Relied On

| Contract | Backend record | Used by | Status (2026-11-23) |
|---|---|---|---|
| Cluster, listing, stall reads | backend ADR-047 D3, D12, D13; Local Market SAD §8; E19-T04 | ADR-001 D4, D11 | Approved, not built |
| Stall cart rules and payment methods | backend ADR-047 D8; E07-T19 | ADR-001 D5, D6 | Approved, not built |
| VietQR payment instructions | backend ADR-047 D7; E07-T18 | ADR-001 D8 | Approved, not built |
| Google sign-in via OIDC | backend ADR-047 D16 | ADR-001 D7 | Configuration at the provider |

## Open Backend Requests

| Request | For | Backend outcome |
|---|---|---|
| `MARKET-REQ-2026-11-23-storefront-client-registration.md` | ADR-001 D4 | Pending |
| `MARKET-REQ-2026-11-23-zalo-mini-app-sign-in.md` | ADR-001 D7 | Pending |
| `MARKET-REQ-2026-11-23-buyer-order-history.md` | ADR-001 D10 | Pending |
| `MARKET-REQ-2026-11-23-order-status-notifications.md` | ADR-001 D10 | Pending |
| `MARKET-REQ-2026-11-23-stall-zalo-contact.md` | ADR-001 D9 | Pending |

The files are in `../backend-api/input/`. If one disappears, look for its outcome in the backend `adr/INDEX.md`.
