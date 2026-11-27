# E02-T18 Stall Photo Gallery and Full-Screen Viewer (J3)

## Metadata
- **Owner:** not assigned, and Claude Code
- **Branch:** `main` (verified 2026-11-27)
- **Parent Epic:** [Epic 02](../02-buyer-journey.md); master index [tasks/README.md](../README.md); plan [stall-profile-plan](../../plans/stall-profile-plan.md)
- **Specs & ADRs:** [ADR-008](../../adr/008-stall-profile-capabilities.md) D3, D4, D6 (approved 2026-11-25); [ADR-001](../../adr/001-storefront-architecture.md) D12 (no UI library), D14; [ADR-002](../../adr/002-shared-ui-package.md); [ADR-010](../../adr/010-first-paint-app-shell.md) D4 (no layout shift); [SAD](../../specs/02-1_SAD_Storefront.md) §2 (`buyer-web` container, CSP not yet decided), §4 J3, §9, §12
- **Backend Contracts:**
  - `photos: [{id, caption, url, width, height, sizes: [{width, height, url}]}]` on `GET /local-market/stalls/{stallId}`: approved photos only, in the stall's order; `url`/`width`/`height` are the 800 rendition; absolute URLs built from `store.media.public-base-url`; none for a suspended stall ([backend ADR-063](../../backend-api/adr/063-stall-serving-area-photos.md) D10; our R15). `caption` at most 80 characters, no control characters (D5). At most 6 photos (D5).
  - `GET /local-market/stall-photos/{photoId}/{size}`, `size` 800 or 1600: **public**, no key or session, `Cross-Origin-Resource-Policy: cross-origin`, `Cache-Control: public, max-age=86400`, `404` with `no-store` ([backend ADR-064](../../backend-api/adr/064-public-stall-photo-renditions.md) D1–D4; our R17). The image host is one fixed `https` origin per environment, `http://localhost` and `http://127.0.0.1` allowed for local development (D6).
  - Built by backend **E19-T15** and **E19-T16** (after E19-T04), neither started (backend `tasks/19-local-market.md`, checked 2026-11-27). Until then, a provisional mock of this shape in `@mnd-market/shared-logic/mocks` (RULES §3).
- **Prerequisites:** E02-T03 (approved 2026-11-23); E02-T16 (approved 2026-11-26) and E02-T17 (approved 2026-11-27), which share the header; R15 accepted with changes (backend ADR-063, approved 2026-11-25); R17 answered (backend ADR-064, approved 2026-11-26)
- **Status:** approved (2026-11-27)

## Objective
On the stall page (J3) of `buyer-web` and `buyer-zalo-app`, under the stall header, show the stall's approved photos, with a full-screen viewer (ADR-008 D4):
- **Gallery:** a horizontal list with scroll snapping. Each photo is a button holding a lazy-loaded `<img>` with `width`/`height` from the profile (no layout shift) and `srcset` from `sizes`. Alt text is the caption, or "Ảnh gian hàng <name>" (numbered when there are several). Nothing when there are no photos.
- **Viewer:** a native `<dialog>` opened by tapping a photo, showing the 1600 rendition when available. Previous and next buttons, the arrow keys, Escape and a close button ("Đóng"), focus kept inside, and focus returned to the photo on close. It names the position ("Ảnh 2 / 4") and shows the caption.
- **Adapter:** `toStallProfile()` keeps `photos` as `[{ id, caption, url, width, height, sizes }]`, at most 6, dropping any entry without a usable URL (`https:`, or `http:` only for `localhost`/`127.0.0.1`, as in backend ADR-064 D6), positive integer sizes, or an invalid caption.

Owning code: `@mnd-market/ui` (gallery and viewer components, styles), `@mnd-market/shared-logic` (`toStallProfile()`, the provisional stall mock), and both apps' stall pages.

Exclusions:
- No carousel or lightbox library, no CDN (ADR-001 D12).
- No upload or review screens (`mnd-admin-webapp`); no "đã xác minh" wording unless the backend's approval is what the profile reflects (ADR-008 D3; it is, since only approved photos are returned, but the wording is not required).
- **No Content-Security-Policy is added.** None exists yet (SAD §2, "Not yet decided"); when one is written, it must allow the image origin of backend ADR-064 D6 in `img-src`. Recorded in the SAD.
- No change to the listing card images.

## Acceptance Criteria
- [x] `toStallProfile()` keeps valid photos in order, at most 6, and drops malformed ones (unit tests in `shared-logic`); the mock returns photos in the backend ADR-063 D10 shape, for at least one stall with several photos, one with a single photo, and one with none
- [x] Gallery: no row without photos; each photo has `width`/`height`, `loading="lazy"`, `decoding="async"`, `srcset`, and alt text; the row scrolls sideways inside itself, never the page (unit tests in `ui`; e2e at 360 px and desktop)
- [x] Viewer: opens on the tapped photo; previous/next by button and arrow keys, no wrap or a clear edge (decided in implementation and recorded); Escape and "Đóng" close it; focus stays inside and returns to the tapped photo; the background does not scroll (unit tests and e2e)
- [x] No layout shift when the photos load: the gallery's height is known before the images arrive (e2e with delayed images)
- [x] Mini App: the same gallery and viewer in the emulated Zalo host; its e2e passes
- [x] `yarn lint`, `yarn test`, `yarn check:deps`, `yarn build`, and both apps' `test:e2e` pass; axe clean on the stall page and with the viewer open
- [x] No secret, phone number, Zalo user ID, or other personal data; photos are never uploaded, stored, or logged by the client (ADR-008 D6, SAD §12)

## Implementation Steps
- [x] Read SAD §4 J3, §9, §12; `stalls.js` and its test; the stall mock; `Stall.jsx`, `ListingCard`, `useConfirm` (existing dialog handling, if any) and their styles; both `StallPage.jsx` and their tests and e2e
- [x] State a local hypothesis and a discriminating check
- [x] Implement the smallest slices: adapter and mock; gallery; viewer; then both stall pages
- [x] Run the required gates; update SAD §4 J3, §9, §12 and the CSP note in §2

## Session Notes & Progress Ledger
### 2026-11-27 (Session 1)
- **Verified:** written from the Epic 02 checklist line and activated in the same session, at the user's request ("E02-T18"). Prerequisites checked:
  - `tasks/completed/` has E02-T03, E02-T16 and E02-T17 `approved`.
  - Backend `adr/INDEX.md`: ADR-063 APPROVED 2026-11-25, and ADR-064 APPROVED 2026-11-26, which supersedes ADR-063 D9 in part, so the photo route is public. ADR-064's file in our `backend-api/input/` is gone (`MARKET-REQ-2026-11-26-stall-photo-image-access.md` deleted by the backend).
  - Backend `tasks/19-local-market.md`: E19-T15 and E19-T16 are not started. **E19-T04 is complete (approved 2026-11-26)**, so the real public profile exists: see the decision below.
  - `git status` before activation: E02-T20 and E02-T17 close-outs, E02-T17 code, and the staged E02-T21 brief, all uncommitted. No gate run yet.
- **References Consulted:** RULES §5, §8; `tasks/README.md`; Epic 02; stall-profile plan; ADR-008; backend ADR-063, ADR-064, `adr/INDEX.md`, `tasks/19-local-market.md`; SAD §2, §12; `listings.js` (image URL rule).
- **Changes:** this brief, created in `tasks/active/`; Epic 02 and stall-profile plan links; R17 outcome in `tasks/README.md`.
- **Blockers/Decisions:**
  - Photos run on the provisional mock until E19-T16.
  - Backend E19-T04 being built means `toStallProfile()`'s other provisional field names can now be checked against the real profile. That belongs to E02-T08 (the phase 1 gate), not to this task; reported to the user.
- **Next:** after the user approves the startup statement, read the files in the first step.

### 2026-11-27 (Session 1, checkpoint: ready for review)
- **Hypothesis:** the stall page needs only a new `ui` component under `StallHeader` fed by `toStallProfile().photos`. The modal handling of `ConfirmDialog` can be shared rather than copied. A fixed row height plus `width`/`height` on each `<img>` keeps the layout still while photos load. That held.
- **Verified:**
  - Focused: `stalls.test.js` 13/13; `StallPhotos.test.jsx` 5/5; `ConfirmDialog.test.jsx` 11/11 after the refactor; web `e2e/stall.spec.js` 10/10 (phone-360, desktop); Zalo `e2e/stall.spec.js` 3/3.
  - **Discriminating run:** without `width`/`height` on the thumbnails, "stall photos take their space before they load" failed at both widths (thumbnails had no size before the images arrived). Restored, it passes.
  - Gates: `yarn lint` clean, after fixing two `react-hooks/exhaustive-deps` warnings in the new `modal-dialog.js`; `yarn test` 44 files, **379/379**; `yarn check:deps` "Dependency direction OK."; `yarn build` both apps (web CSS 26.47 kB, 5.25 kB gzip; `index.html` unchanged at 8.26 kB); `yarn test:e2e` **58/58** web and **16/16** Zalo.
  - Browser checks at 360 px: `stall-photos.png` (gallery under the header, the second photo cut at the edge, so the row reads as scrollable) and `stall-photo-viewer.png`. The first viewer screenshot showed the photo drawn at its natural size, too small, because a fixture smaller than its declared size shrank it. Fixed with `width: 100%; height: 100%; object-fit: contain`, then rechecked. axe clean on the page and with the viewer open. Photo requests carry no `X-API-Key` and no `Authorization` (asserted on both apps). Zalo in the emulated host only.
  - Secret scan of the code diff: no new match.
- **References Consulted:** ADR-008 D3, D4, D6; backend ADR-063 D5, D9, D10 and ADR-064 D1–D6; SAD §2, §4 J3, §9, §12; `stalls.js`, the stall mock; `Stall.jsx`, `ConfirmDialog.jsx`, `_dialog.scss`, `_base.scss`; both `StallPage.jsx`; both apps' `e2e/checks.js`, `zalo-host.js`, `stall.spec.js`.
- **Changes:**
  - `shared-logic`: `toStallProfile()` adds `photos` (`toPhotos`: at most 6, unique ids, `https` or localhost `http` URLs, positive integer sizes, caption at most 80 code points without control characters, `sizes` smallest first and always holding the 800 rendition). The note check now shares `validText`. Mock: `MOCK_PHOTO_ORIGIN` (`https://media.mock.mnd-market.test`, which does not exist) and `MOCK_STALL_PHOTOS`: Bếp Cô Ba has 3 photos (one portrait, one without a caption), Cơm Nhà Lan 1, the others none. Exported from `mocks`. A development build with mocks shows the alt text, since the host does not exist.
  - `ui`: `StallPhotos.jsx` (`StallPhotos`, `PhotoViewer`, `photoAlt`), `_stall-photos.scss`, exports. `modal-dialog.js` (`useModalDialog`, `trapTab`), extracted from `ConfirmDialog`, which now uses it with unchanged behaviour (11/11).
  - Both `StallPage.jsx`: `<StallPhotos>` under the header.
  - e2e: both `checks.js` serve the mock photo host from `e2e/fixtures/stall-photo-{landscape,portrait}.jpg`. These are 800×600 and 600×800 JPEGs drawn on a canvas (JFIF, no EXIF), served with the backend's headers and logged to `photoLog`, kept apart from the API log. New tests in both `stall.spec.js`.
  - SAD §2 (future CSP must allow the photo origin), §4 J3, §9, §12.
- **Blockers/Decisions:**
  - Previous and next **wrap around**, with the position always shown, rather than disabling a focused button at the ends.
  - No CSP added (none exists).
  - Same close rule as E02-T17: on the mock until backend E19-T16.
  - Not checked on a real Zalo client: `<dialog>` in the Zalo webview, and whether Zalo needs the photo host allowed in the Mini App's domain settings. Check with R6's real-client check before E02-T08.
- **Next:** user review.

### 2026-11-27 (approved)
- **Verified:** approved by the user on the provisional photo mock (close rule of 2026-11-26). Not committed yet.
- **Changes:** status `approved`; brief moved to `tasks/completed/`; Epic 02 and the stall-profile plan ticked; `adr/INDEX.md` ADR-008 status updated.
- **Next:** when backend E19-T16 is built, check `toStallProfile().photos` against the real profile. Check `<dialog>` and the photo host in a real Zalo client together with R6's `Origin` check, before E02-T08.
