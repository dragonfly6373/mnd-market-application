# ADR-030: Storefront Search in Both Apps

**Status:** APPROVED (autopilot, 2026-12-04, run 25). The decision to build it is the user's: "user decision 2026-12-04 (follow-up 9)" (plan storefront search as a new market epic: a search bar and a results page in both apps over `GET /search`). The design below is autopilot's; defaults of §3 are confirmed by user decision 2026-12-03 (H).
**Date:** 2026-12-04
**Backend records relied on:** [backend ADR-087](../backend-api/adr/087-catalog-search-on-postgresql-fts.md) D3, D5, D6 and the built route `CatalogSearchController` (`GET /search?q=&channelId=&page=&limit=`, store-api `cd0bc301`). Nothing new is requested: see D4 for why no `MARKET-REQ` is needed.

## 1. Decisions

| # | Decision |
|---|---|
| D1 | **Entry points.** Web: a search bar (a form, `role="search"`, label "Tìm trong toàn chợ") in a strip directly **below** the header, shown while a cluster is selected and hidden on `/search`, `/sign-in`, `/auth/*`, `/checkout` and `/clusters`. It sits outside the `<header>` element on purpose: the first-paint shell's header box must match the mounted app's (ADR-010 D4, `first-paint.spec.js`), and a search row inside the header would change its height. Mini App: the same bar at the top of the home page (the Mini App has no header of its own, ADR-012 D1). Both only **navigate** on Enter to `/search?q=<text>`. They never read from the backend while the buyer types, so a shell that renders the bar needs no new request stub. The bar is named differently from the home page's own filter box ("Tìm món hoặc gian hàng", which filters the open stalls' listings and stays as it is). |
| D2 | **Results page.** Route `/search` in both apps (English; buyer text in Vietnamese; Storefront SAD §4). The state is the URL: `q` (trimmed text) and `page` (1-based, absent = 1; the backend page is zero-based and the client converts). The page has its own search box (debounced 400 ms, Enter commits at once, clear button); typing replaces the URL entry (`replace`), paging pushes one. A reload or a shared link shows the same page. |
| D3 | **Request.** `GET /search?q=&channelId=<selected cluster's salesChannelId>&page=<page-1>&limit=20`, only when the committed `q` has **2 to 100 characters** (the backend bounds, backend ADR-087 D5) and a cluster is selected. A shorter text shows "Nhập ít nhất 2 ký tự để tìm kiếm." and sends nothing. Without a cluster the page opens the cluster picker (like home). `q` is cut at 100 characters by the input (`maxLength`). The request carries the storefront's publishable key like the other catalog reads. |
| D4 | **A hit becomes a stall page.** The backend returns catalog **products** `{ productId, title, handle, subtitle, thumbnail, ownerStoreId, score }` (backend ADR-087 D3: products only, no price, no stall name, no variants). The storefront is stall-based, and a stall page is `/stalls/:stallId`. `ownerStoreId` is the stall's store, so the client resolves each distinct `ownerStoreId` of the page through the built `GET /local-market/stalls?storeId=` (`useQueries`, cached 5 minutes under the existing `stallByStoreKey`, at most 20 distinct stores, fewer in practice) to get the stall name and its ID. The card shows the title, the subtitle, the thumbnail (when present) and the stall name, and links "Xem gian hàng" to `/stalls/:stallId`. A store that is not a stall (`404`) keeps its card without a link and without a stall name. No `MARKET-REQ` is needed: the product-level deep link ("open this product on the stall page") is deferred, not blocked (§2). confirmed by user decision 2026-12-03 (H): `ownerStoreId` is the stall's own store ID; a hit whose store maps to no stall is shown unlinked. |
| D5 | **Switch off.** The backend switch `store.search.enabled` is off by default, and then `GET /search` is `404`. A `404` shows "Tìm kiếm chưa khả dụng. Bạn có thể tìm món ở trang chủ." with a link to home; it is not retried and not an error screen. A `400` (a query the backend refuses) shows "Từ khoá không hợp lệ. Vui lòng thử từ khác." Any other failure uses the shared error state with "Thử lại". Before the first ready index the backend answers an empty page: the normal empty state applies. |
| D6 | **Empty and paging states.** No hit: "Không tìm thấy kết quả cho “<q>”" with a hint to try another word (the backend is accent-insensitive and typo tolerant, so the hint does not say so). Paging is "Trang trước" / "Trang sau" with "Trang X / Y" (Y from `meta.total` and the limit, capped at the backend's first 1000 results, i.e. at most 50 pages of 20). A polite status line says the number of results. The score is never shown. |
| D7 | **Personal data and logging.** The text a buyer types is in the URL and in the query key only; it is never stored in `localStorage` or logged, and the search request log of the e2e checks holds the path only. Results are server state (TanStack Query, `staleTime` 60 s). |
| D8 | **Layering.** `packages/shared-logic/src/search/search.js` (`fetchSearch`, `toSearchHit`, `searchProblem`, `useStoreSearch`, URL helpers, no router import), `mocks/search.mock.js` (the built route; option `search: false` makes it `404`), `packages/ui` `HeaderSearch`, `SearchPageBox`, `SearchResults`; each app's `SearchPage` and route. No new dependency. |

## 2. Deferred and rejected scope

Deferred: opening a product on the stall page (a `?product=` highlight); suggestions while typing; recent searches (would need storage and a privacy decision); filters on the results (category, fulfillment); price on a card (the hit has none; a product read per hit is not worth the requests); a region filter (backend ADR-087 D5: none). Rejected: matching the client's listing filter and `GET /search` into one box (they answer different questions: open stalls' listings versus the whole channel's catalog).

## 3. Defaults (confirmed by user decision 2026-12-03 (H))

1. D4: `ownerStoreId` resolves to a stall through `GET /local-market/stalls?storeId=`; a hit without a stall is shown unlinked.
2. D2, D6: 20 results per page, `page` in the URL 1-based, a 400 ms pause.
3. D1: the Mini App entry is on the home page, not a separate tab; the web entry is a strip below the header on most pages (not inside it).
4. Vietnamese wording of D3, D5, D6.

## 4. Tasks authorized

[Epic 10](../tasks/completed/10-storefront-search.md): E10-T01 (shared-logic and mock), E10-T02 (UI and both apps), E10-T03 (stubbed e2e, strict).
