# ADR Quick Reference

**Last Updated:** 2026-11-23.

| Topic | What | How | Why | ADR |
|---|---|---|---|---|
| Layout | One Yarn 1 monorepo | `apps/buyer-web`, `apps/buyer-zalo-app`, `packages/api-client`, `packages/shared-logic`, `packages/styles`, `packages/ui` (ADR-002) | One source for data, state, and design on both platforms | 001 D2, 002 D1 (APPROVED) |
| Shared UI | One copy of shared components | `packages/ui`: `Icon`, states, `ConfirmDialog`/`useConfirm`, and their SCSS; no SDK, router, or data access | Both apps behave the same, including the D6 dialog | 002 D1–D5 (APPROVED) |
| Language | JavaScript, React 18 | Vite for web, ZMP CLI and `zmp-sdk` for Zalo; ESLint and Vitest | Low entry cost, fast builds | 001 D3 (APPROVED) |
| API | Backend contracts only | `api-client`; `{data, meta, errors}`; cluster `X-API-Key`; provisional mocks marked `*.mock.js` | The backend owns the market (backend ADR-047) | 001 D4 (APPROVED) |
| Cart | Backend owns lines and prices | One cart per stall; switching stall asks first (Keep / Start new) | No silent loss of a buyer's cart | 001 D5, D6 (APPROVED) |
| Sign-in | Google on web; Zalo requested | No SMS-code login | Backend ADR-029, ADR-047 D16 | 001 D7 (APPROVED) |
| Payment | `cod`, `vietqr_direct` | QR from `GET /orders/{id}/payment-instructions`; merchant confirms | The platform never moves money | 001 D8 (APPROVED) |
| Contact | Contact via Zalo | Backend contact handle; never show the phone number | Seller privacy | 001 D9 (APPROVED) |
| Styling | Sass modules and tokens | `@use` only; tokens in `packages/styles`; self-hosted MDI subset; no Tailwind or CDN | Consistency and bundle size | 001 D12 (APPROVED) |
| Secrets | None in clients | Zalo secret dev/test only, outside bundles; rotate before production | Bundles are public | 001 D13 (APPROVED) |

## Current Input Boundary

- `input/SAD_Storefront_Application.md`: processed 2026-11-23 into ADR-001 (APPROVED 2026-11-23); see [the processing summary](../specs/STOREFRONT_PROCESSING_SUMMARY.md). Plan and epics approved 2026-11-23; kept until it is committed locally and the user confirms removal.
