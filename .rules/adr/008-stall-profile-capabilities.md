# ADR-008: The Stall Page Shows Where a Stall Delivers, Its Seating, and Staff-Approved Photos

**Status:** APPROVED (2026-11-25). On 2026-11-25 the user answered the intake questions on `input/StallProfile_Configuration.md` (dine-in as an information badge only; photos requested from the backend with platform staff approval), and approved this record, the plan, and the SAD changes the same day.
**Date:** 2026-11-25
**Scope:** What the stall page (J3) shows beyond the current profile, on both apps: a delivery-area badge, dine-in seating and the stall's delivery note, and a photo gallery with a full-screen viewer. Dispositions every section of `input/StallProfile_Configuration.md`.
**Related Spec:** [Storefront SAD](../specs/02-1_SAD_Storefront.md) §4 J3, §8, §9, §12
**Related ADRs:** [ADR-001](001-storefront-architecture.md) D9, D12; [ADR-002](002-shared-ui-package.md) D2; [ADR-003](003-backend-storefront-contracts.md) D2, D6
**Backend records relied on:** [backend ADR-047](../backend-api/adr/047-local-market-residential-mvp.md) D6, D9; [backend ADR-048](../backend-api/adr/048-market-buyer-storefront-client.md) D10; [backend ADR-051](../backend-api/adr/051-stall-menu-listing-filter.md) D5; [backend ADR-053](../backend-api/adr/053-storefront-key-header-mini-app-origin.md) D1; [backend ADR-058](../backend-api/adr/058-stall-checkout-details-on-cart.md) D2

---

## 1. Problem

The input proposes three stall "capabilities" (intra-cluster delivery, dine-in, "verified" serving-area photos). It specifies them as a backend migration (`V31__…`), Java DTOs, and a route, plus the badges and a carousel for both apps.

Facts checked on 2026-11-25:

- The database, Java, and REST parts are backend work. This repository can only request them (RULES §3).
- **The proposed route conflicts with accepted contracts.** It uses `GET /api/v1/market/stalls/{stallId}` with an `X-Publishable-Key` header. The accepted route is `GET /local-market/stalls/{stallId}` (backend ADR-051 D5, E19-T04, not built), and the key travels in `X-API-Key` (backend ADR-053 D1). The proposal's field names (`stallName`, `location.unitNumber`, `serviceCapabilities`) do not match it either.
- **Self-delivery is already inside the cluster.**
  - A stall's modes are `offers_self_delivery` and `offers_pickup` (V057).
  - Self-delivery goes to a block and a unit in the stall's cluster (backend ADR-047 D9, ADR-058 D2).
  - So a `cluster_delivery_only` flag could only ever be `true` in phase 1, and `has_pickup` repeats `offers_pickup`.
- **No dine-in** concept and **no stall media** exist in the backend. Backend ADR-047 D6 chose an identity check with no images. That concerns ID documents, not photos of a place.
- The proposal's `merchantContact` carries a `zaloUserId` and a `phoneProvenance`. Contact is returned only when the stall opts in (backend ADR-048 D10), and the client never shows or stores a merchant phone (ADR-001 D9, ADR-003 D6).
- The proposal's badge text is in English. Buyer-facing text is Vietnamese (RULES §9).

## 2. Decisions

| # | Question | Decision |
|---|---|---|
| D1 | Delivery area | **Derived, no new field.** When a stall offers `SELF_DELIVERY`, its mode reads "Giao trong <cluster name>" (icon `map-marker-radius`) instead of "Giao tận nơi". The cluster name comes from the cluster the profile names, with the selected cluster as the fallback. The `cluster_delivery_only` flag is rejected. Delivered by **E02-T16** on both apps, with no backend dependency. |
| D2 | Dine-in and the delivery note | **Information only** (user, 2026-11-25). A badge "Có chỗ ngồi tại quầy · <n> chỗ" (or without the count when unknown), icon `silverware-fork-knife`, and nothing when there is no seating. The stall's delivery note is shown under the delivery mode. Requested as **R14** (`MARKET-REQ-2026-11-25-stall-dine-in-and-delivery-note.md`): `dineIn {available, seats}` and `deliveryNote` on the public profile. Ordering stays self-delivery or pickup. **E02-T17**, after R14 and its backend task. |
| D3 | Photos | **Staff-approved photos from the backend** (user, 2026-11-25), requested as **R15** (`MARKET-REQ-2026-11-25-stall-serving-area-photos.md`). The request covers upload by stall staff, re-encoding with all metadata (GPS included) stripped, platform staff approval, and `photos [{id, url, width, height, caption}]` with approved photos only. The storefront shows only what the profile returns, so the word "đã xác minh" (verified) appears only once R15's approval exists. **E02-T18**, after R15. |
| D4 | Gallery and viewer | Built in `@mnd-market/ui`, with **no carousel or lightbox library** (ADR-001 D12). The gallery is a horizontal list with scroll snapping under the stall header: lazy-loaded `<img>` elements with `width`/`height` (no layout shift), and alt text from the caption or "Ảnh gian hàng <name>". Tapping a photo opens a full-screen viewer in a native `<dialog>`. The viewer has previous and next buttons, the arrow keys, Escape and a close button, focus kept inside, and focus returned to the photo on close. In the Mini App the same component runs inside ZMP. Images come only from the backend's `https` URLs, and the image host goes into the content security policy once R15 names it. |
| D5 | Rejected parts | The `V31` migration and the Java DTOs (backend scope). The route and header (accepted contracts stand). `cluster_delivery_only` and `has_pickup` (D1). `merchantContact.phoneProvenance` and any phone data (ADR-001 D9). `exactAddress` (the public location label of block and unit stays; backend Local Market SAD §10). The English badge text, and the `bag-carry-on` "takeaway only" badge: the absence of a seating badge already says so, and the modes say how to receive the order. |
| D6 | Personal data | The profile fields of D2 and D3 are public stall data. Photos can still show people. R15 asks for a review rule (no residents' faces, no children, no apartment numbers or documents) and for metadata stripping. The client never uploads, stores, or logs photos. It renders them only from the profile in the query cache, and relies on normal browser image caching. |

## 3. Deferred or Rejected

- **Deferred:**
  - Dine-in as an order mode (eat at the stall).
  - Filtering listings by dine-in.
  - Delivery outside the cluster, which would need a new backend ADR before `cluster_delivery_only` could mean anything.
  - Photo upload screens, which belong to `mnd-admin-webapp`.
- **Rejected:** see D5.

## 4. Consequences

- **Epic 02** gains E02-T16 (now), E02-T17 (after R14), and E02-T18 (after R15), planned in [stall-profile-plan](../plans/stall-profile-plan.md).
- **Icons:** `silverware-fork-knife` and `map-marker-radius` are already in the subset; the gallery needs `chevron-left`, `chevron-right`, and `close`, which are there too.
- **SAD:** §4 J3, §9 (R14, R15), §12.
- Task IDs: E02-T16, E02-T17, E02-T18.
