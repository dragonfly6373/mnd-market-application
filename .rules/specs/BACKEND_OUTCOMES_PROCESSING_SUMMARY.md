# Backend Outcomes Processing Summary (Requests R1–R5)

**Source:** the backend's answers to the five `MARKET-REQ-2026-11-23-*` requests (ADR-001 §4). These are [backend ADR-048](../backend-api/adr/048-market-buyer-storefront-client.md), [ADR-049](../backend-api/adr/049-buyer-self-registration-zalo-mini-app-sign-in.md) and [ADR-050](../backend-api/adr/050-buyer-order-status-notifications.md), all approved 2026-11-23 and not built, with the [Zalo Mini App platform reference](../backend-api/specs/E02-T25_Zalo_Mini_App_Platform_Reference.md). The backend deleted the request files after recording these outcomes (backend ADR-016).
**Processed:** 2026-11-23, per RULES §6–§7, after the E01-T07 close found the links broken.
**Decision:**
- The user chose to process the outcomes before Epic 02.
- The user answered the four intake questions:
  - web contact: a hint, with no button or link;
  - Zalo phone: asked at sign-in, optional;
  - the Zalo secret: redacted now;
  - web sign-in: at checkout.

**Outputs:**
- [ADR-003](../adr/003-backend-storefront-contracts.md) (APPROVED 2026-11-23);
- [Storefront SAD](02-1_SAD_Storefront.md) §4, §5, §7, §8, §9 and §12 changes, approved with it;
- backend request `MARKET-REQ-2026-11-23-mini-app-origin`, new;
- the [plan](../plans/storefront-plan.md) and [Epic 02](../tasks/02-buyer-journey.md) revised 2026-11-23: new E02-T13 (storefront key) and E02-T14 (FCP app shell), updated E02-T01 and T04–T12, and Phase B briefs staged in `tasks/backlog/` (approved 2026-11-23).

**Input file status:** there is no file in `.rules/input/`; the sources are backend records, read in place.

## Mapping

| Backend decision | Disposition | Where |
|---|---|---|
| ADR-048 D1 buyer client, publishable keys only | **Adopted.** Matches ADR-001 D1, D13. | ADR-003 D1 |
| ADR-048 D2 one storefront key per environment; clusters carry `salesChannelId`, `regionId`; no key in responses | **Adopted, with changes in our code.** The per-cluster key in `shared-logic` is replaced by `VITE_STOREFRONT_PUBLISHABLE_KEY`. | ADR-003 D2; SAD §5.1, §5.4; new Epic 02 task |
| ADR-048 D3, D4 web same-origin `/api`; Mini App origin allow-listed | **Adopted.** We send the origin. | ADR-003 D3; `MARKET-REQ-2026-11-23-mini-app-origin` |
| ADR-048 D5, D6 `/me/orders` and `buyerStatus` | **Adopted.** The wording table is keyed by `buyerStatus`. | ADR-003 D5; SAD §7; E02-T10 |
| ADR-048 D7 stall checkout needs sign-in | **Adopted.** The web asks at checkout (user). | ADR-003 D4, D5; SAD §4; E02-T05, T06 |
| ADR-048 D8 no buyer cancellation | **Adopted.** The order screen points to contact. | ADR-003 D5 |
| ADR-048 D9 stall by `storeId` | **Adopted.** | ADR-003 D5; SAD §4 J7 |
| ADR-048 D10 contact `zaloUserId`, `url: null` | **Adopted.** Mini App `openChat`; web hint (user). | ADR-003 D6; SAD §8; E02-T11 |
| ADR-048 D11 checkout completion into an order | **Adopted.** The path waits for backend E07-T20. | ADR-003 D5; SAD §4 J5–J6; E02-T06, T07 |
| ADR-049 D1 self-registration at first OIDC sign-in | **Adopted.** | ADR-003 D4; E02-T05 |
| ADR-049 D2, D3 `POST /auth/zalo-mini-app`, optional phone token | **Adopted.** The phone is asked at sign-in and is optional (user). | ADR-003 D4; E02-T09 |
| ADR-049 D4 explicit identity link | **Deferred** on the client to a later task. A notice is shown for now. | ADR-003 D4, §3 |
| ADR-049 D5 `POST /me/customer` | **Adopted.** | ADR-003 D4 |
| ADR-050 D1–D6 Web Push events and routes | **Adopted** for `buyer-web`. | ADR-003 D7; E02-T12 |
| ADR-050 D7 Zalo channel deferred | **Accepted.** The Mini App has no notifications. | ADR-003 D7 |
| Platform reference: secret in the backend environment | **Adopted.** Our dev copy is redacted (user). | ADR-003 D8; RULES §1 |

## Facts Checked Against the Sources (2026-11-23)

- **The request files are gone.** `backend-api/input/` no longer holds the five request files. The backend `adr/INDEX.md` records ADR-048–050 as approved 2026-11-23, citing them as sources.
- **Key code to change:**
  - `packages/shared-logic/src/stores/cluster-store.js` `isValidCluster` requires `publishableKey` matching `^pk_`, and `getSelectedApiKey()` returns it.
  - `createStorefrontApiClient` wires `getApiKey: getSelectedApiKey`.
  - The cluster store persists under `mnd-market.cluster`, version 1.
- **The client already matches the base path:** `/api` is the default `baseUrl` and the dev proxy strips it, matching backend ADR-048 D4.
- **Origin hint:** `zmp-sdk` 2.53.4 `appEnv` sets `isMp` for host `h5.zdn.vn` with a `/zapps` path (read in E01-T06). The Mini App origin is unconfirmed on a device.
- **The secret:** after the redaction, no working-tree file contains it (scan 2026-11-23). Commit `1d175eb` still does.
