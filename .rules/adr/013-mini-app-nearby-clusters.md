# ADR-013: Mini App Clusters Nearest First From a Zalo Location Token

**Status:** APPROVED (2026-12-01). On 2026-12-01 the user approved the purpose line (D2) and writing this record ("Go ahead") with E02-T15's startup statement, then approved this record with E02-T15.
**Date:** 2026-12-01
**Scope:** How `buyer-zalo-app` orders the cluster picker (J1) by the buyer's position, and how it handles the Zalo location token and access token. It adds nothing to the web picker (E02-T01).
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §3, §4 J1, §9, §12
**Related ADRs:** [ADR-001](001-storefront-architecture.md) D14; [ADR-003](003-backend-storefront-contracts.md) D2; [ADR-012](012-zalo-mini-app-sign-in.md) (the Zalo binding)
**Backend records relied on:** [backend ADR-054](../backend-api/adr/054-cluster-discovery-zalo-location-token.md) D1–D7, D9 (the answer to our R7); [Zalo Mini App platform reference](../backend-api/specs/E02-T25_Zalo_Mini_App_Platform_Reference.md) §3A. Backend E02-T28 and E19-T12 are **not built** (2026-12-01).
**Task:** [E02-T15](../tasks/completed/E02-T15-mini-app-nearby-clusters.md)

---

## 1. Problem

Until now the Mini App listed clusters by name only, because `zmp-sdk`'s `getLocation()` returns a token that only a server holding the Mini App secret key can turn into a position. Backend ADR-054 accepted `POST /local-market/clusters/nearby` with `{zaloAccessToken, zaloLocationToken}` in the body.

Facts checked on 2026-12-01 (`zmp-sdk` types and constants in `node_modules/zmp-sdk`):
- `getLocation()` resolves `{ token }`; `latitude` and `longitude` are deprecated. It returns `""` in Zalo's development environment and outside the Zalo app.
- A declined prompt rejects with the SDK's `USER_DENIED` code (`-2002`, mapped from the native `-1`). Zalo remembers the answer for later calls.
- The API must be granted to the Mini App ID in the Zalo console, otherwise it fails for ordinary users but not for developers and admins.
- Zalo's review asks that the purpose be explained before the prompt (policy 3.3.4).
- A location token can be read once and expires after 2 minutes (Zalo reference §3A).
- In a plain browser, the real SDK's `getLocation()` ends at once without a token (E02-T15 e2e).

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | When location is asked | **Only after the buyer taps "Dùng vị trí của tôi"**, as on the web. Nothing calls Zalo or the backend before the tap, and the answer is not remembered. |
| D2 | The purpose | **The Mini App's panel explains it before the tap** (user, 2026-12-01): "Chia sẻ vị trí để xem các chợ gần bạn trước. Vị trí chỉ dùng để sắp xếp danh sách, không được lưu lại." It is shown while the buyer can ask (idle, locating, unavailable), outside the live status line. The web panel has no such line. |
| D3 | The call | `shared-logic` `locateNearbyClusters(apiClient, zalo)` asks the binding for the location token, then for the access token, and posts both at once. It allows **6 s** for the request (backend ADR-054 D6). The backend's order is kept, and the list shows no distance (the response has none). |
| D4 | The tokens | **Never kept.** The call runs as a TanStack mutation with **no variables**. Its function fetches the tokens itself, so they are not in a query key, the mutation cache, storage, a URL, a header, or a log. The error carries only a reason and the client's error, which never holds the request body. |
| D5 | Failures | A declined prompt (`USER_DENIED`) → "Bạn chưa cho phép dùng vị trí…" with no retry button, since Zalo remembers the decline. Any other outcome is "Chưa lấy được vị trí lúc này…" with "Thử lấy vị trí lại", which asks Zalo for a **fresh** token. That covers no token, no access token, any other Zalo error, `400`, `422 LOCATION_TOKEN_INVALID`, `503 LOCATION_UNAVAILABLE`, the 6 s budget, and offline. In every failure the list by name stays on screen. No covering cluster → the existing "Chưa có chợ nào phục vụ vị trí của bạn" with "Xem tất cả chợ". |
| D6 | The mock | `clusters.mock.js` serves a **provisional** `POST /local-market/clusters/nearby` shaped like backend ADR-054 D1 and D5, with fictional tokens: `zloc_mock_ehome3` (inside Ehome 3), `zloc_mock_far` (no cluster), `zloc_mock_expired` (`422`) and `zloc_mock_down` (`503`); an unknown token gets `422`. It is replaced by the real route when backend E19-T12 is built. |

## 3. Deferred or Rejected

- **Asking automatically on opening the picker.** Rejected: Zalo's review and D1.
- **Remembering the decision or the position.** Rejected: ADR-054 D7, and SAD §12.
- **Showing distance in the Mini App.** Deferred with backend ADR-054's `distanceMeters`.
- **Sending the buyer to Zalo's permission settings after a decline** (`openPermissionSetting`). Deferred: no request for it.

## 4. Consequences

- `platform/zalo.js` gains `getLocationToken()` (`readLocationToken`); the e2e `zmp-sdk` stand-in gains `getLocation`.
- `ui` `ClusterPicker` takes an optional `location.purpose`.
- **Before release:** the `getLocation` API permission must be granted to the Mini App ID in the Zalo console. The real-device check (a token converted by the backend, ADR-054 D9) waits for backend E02-T28 and E19-T12 and belongs with our E02-T08 device checks.
- If backend ADR-054 D9(c) fails (no access token for a buyer without user-info consent), the backend amends its D2. Until then, a missing access token is "unavailable" here (D5).
- Delivered by E02-T15 (approved 2026-12-01) on the provisional mock.
