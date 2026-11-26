# Stall Profile Input Processing Summary

**Source:** `.rules/input/StallProfile_Configuration.md` ("Stall Profile & Storefront Capability Configuration Specification").
**Processed:** 2026-11-25, per RULES §6–§8.
**Decision (user, 2026-11-25):**
1. Dine-in is an information badge only, with the stall's delivery note; requested from the backend (R14).
2. Stall photos are requested from the backend with platform staff approval before buyers see them (R15).

**Outputs:**
- [ADR-008](../adr/008-stall-profile-capabilities.md) (APPROVED 2026-11-25);
- the [Storefront SAD](02-1_SAD_Storefront.md) §4 J3, §9, §12 (changes APPROVED 2026-11-25);
- the [implementation plan](../plans/stall-profile-plan.md) (APPROVED 2026-11-25);
- [Epic 02](../tasks/02-buyer-journey.md), extended with E02-T16 (brief in `tasks/backlog/`), E02-T17, E02-T18;
- backend requests: R14 `MARKET-REQ-2026-11-25-stall-dine-in-and-delivery-note.md` (accepted, backend ADR-062) and R15 `MARKET-REQ-2026-11-25-stall-serving-area-photos.md` (accepted with changes, backend ADR-063). Then R17 `MARKET-REQ-2026-11-26-stall-photo-image-access.md` (pending) for loading photos from an `<img>`.

**Input file status:** kept in `.rules/input/`. ADR-008, the plan, the SAD changes, and the epic extension were approved on 2026-11-25 (RULES §12 a), and this summary records the mapping (b). Removed 2026-11-25 after the user confirmed (c); readable at `git show c0b7f5a:.rules/input/StallProfile_Configuration.md`.

## Mapping

| Proposal section | Disposition | Where |
|---|---|---|
| §1 Rationale: stalls declare their capabilities to build trust | **Adopted.** | ADR-008 §1 |
| §1.1 `cluster_delivery_only` | **Changed.** No flag: phase 1 self-delivery is always inside the cluster (backend ADR-047 D9, ADR-058 D2). The badge is derived from the modes. | ADR-008 D1; E02-T16 |
| §1.2 `has_dine_in` | **Changed.** Information only (user), not an order mode; requested with a seat count. | ADR-008 D2; R14; E02-T17 |
| §1.3 `serving_area_images`, "verified" | **Changed.** Requested with platform staff approval (user), metadata stripping, and a review rule. "Verified" only through that approval. | ADR-008 D3, D6; R15; E02-T18 |
| §2 `V31__…` migration, index, comments | **Rejected here.** Backend scope; the backend's own migration numbering applies (V057 is the stall schema). Replaced by R14 and R15. | ADR-008 D5 |
| §2 `delivery_note` | **Changed.** Requested as `deliveryNote` (at most 160 characters, shown only with self-delivery). | R14 |
| §2 `has_pickup` | **Rejected.** Repeats `offers_pickup` (V057). | ADR-008 D5 |
| §2 `dine_in_capacity` | **Changed.** `dineIn.seats`, nullable when unknown. | R14 |
| §3 Java entity and `StallCapabilityDTO` | **Rejected here.** Backend scope. | ADR-008 D5 |
| §4.1 `GET /api/v1/market/stalls/{stallId}` with `X-Publishable-Key` | **Rejected.** The accepted route is `GET /local-market/stalls/{stallId}` (backend ADR-051 D5), and the key goes in `X-API-Key` (backend ADR-053 D1). The new fields are requested on that route. | ADR-008 D5; R14; R15 |
| §4.1 `location.exactAddress` | **Rejected.** The public location label (block and unit) already covers it (backend Local Market SAD §10). | ADR-008 D5 |
| §4.1 `merchantContact.zaloUserId`, `phoneProvenance` | **Rejected.** Contact appears only when the stall opts in (backend ADR-048 D10); no phone data (ADR-001 D9; ADR-003 D6). | ADR-008 D5 |
| §5.1 Delivery boundary badge, `mdi-map-marker-radius` | **Adopted with changes.** Vietnamese text "Giao trong <cluster name>"; replaces the "Giao tận nơi" mode label. | ADR-008 D1; E02-T16 |
| §5.2 Dine-in badge with capacity | **Adopted with changes.** "Có chỗ ngồi tại quầy · <n> chỗ", icon `silverware-fork-knife`. | ADR-008 D2; E02-T17 |
| §5.2 "Takeaway & Local Delivery Only" badge, `mdi-bag-carry-on` | **Rejected.** No badge means no seating; the modes say how to receive the order. | ADR-008 D5 |
| §5.3 Carousel and full-screen viewer | **Adopted with changes.** Scroll-snap gallery and a `<dialog>` viewer in `@mnd-market/ui`, with no library. | ADR-008 D4; E02-T18 |
| English UI strings throughout | **Changed.** Buyer-facing text is Vietnamese (RULES §9). | ADR-008 D1, D2 |

## Facts Checked Against the Sources (2026-11-25)

- **Stall modes:** `offers_self_delivery` and `offers_pickup`, with `CHECK (… OR …)` (backend Local Market SAD §2, the V057 note). There is no dine-in.
- **Stall profile route and fields:** `GET /local-market/stalls/{stallId}`. It returns name, location label, fulfillment modes, today's hours, operating now, `storeId`, `clusterId`, and `contact` when opted in (backend Local Market SAD §8; ADR-051 D5). Approved, not built (E19-T04).
- **Key header:** `X-API-Key` (backend ADR-053 D1). The proposal's `X-Publishable-Key` does not exist.
- **Images:** the backend stores no stall images. ADR-047 D6 chose an identity check without images, and its rejected list includes document images.
- **Self-delivery scope:** a block and a unit in the cluster, as free text (backend ADR-058 D2, D11); no delivery fee.
- **This repository:** the stall header already lists the modes ("Giao tận nơi", "Tự đến lấy") in `packages/ui/src/components/Stall.jsx`. The MDI subset already has `map-marker-radius`, `silverware-fork-knife`, `chevron-left`, `chevron-right`, and `close`.
