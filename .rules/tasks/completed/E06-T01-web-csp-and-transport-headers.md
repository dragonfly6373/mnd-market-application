# E06-T01 CSP and Transport Headers for the Web Image

## Metadata
- **Owner:** not assigned and autopilot agent
- **Branch:** sandbox/main
- **Parent Epic:** [tasks/completed/06-web-security-headers.md](06-web-security-headers.md); master index [`tasks/README.md`](../README.md)
- **Specs & ADRs:** [ADR-022](../../adr/022-web-csp-and-transport-headers.md) D1–D7; Storefront SAD §2, §12
- **Backend Contracts:** backend ADR-064 D6 (media origin); backend ADR-048 D3, D4 (same-origin API); no open MARKET-REQ
- **Prerequisites:** E02-T14 (shell style, approved), E02-T18 (photos, approved)
- **Status:** approved (autopilot, 2026-12-03)

## Objective
The nginx image sends the CSP of ADR-022 D1 with origins from run-time configuration, the transport headers of D4, and the e2e of D5 proves the main flows run with no violation. Exclusions: the Mini App, TLS termination, reporting.

## Acceptance Criteria
- [x] Policy template, entrypoint script and style hash wired into the Dockerfile; no `unsafe-*`, no hard-coded host (unit tests).
- [x] Origins validated at start-up; a bad value stops the container (unit tests of the script).
- [x] HSTS only for a TLS request; `Referrer-Policy`, `X-Content-Type-Options`, `Permissions-Policy` on every site location (unit tests).
- [x] e2e `csp.spec.js` (project `csp-phone-360`) is listed (`--list`: 104 tests, 4 new); host e2e PASSED at 70d60ce, never run here (no browser).
- [x] Gates: lint, check:deps, vitest, build, `playwright --list`.
- [x] No secrets; no personal data in the policy or logs.

## Implementation Steps
- [x] Read the nginx config, the build and the Dockerfile.
- [x] Template, `.envsh`, hash script, `build/csp.js`, preview headers, Playwright project.
- [x] Tests, ADR, SAD, index, README.

## Session Notes & Progress Ledger
### 2026-12-03 (Session 1, autopilot run 18)
- **Verified:** `yarn lint` clean; `yarn check:deps` OK; `yarn vitest run --maxWorkers=2`: 84 files, 872 tests passed (19 new in `build/csp.test.js`: rendered directives, no `unsafe-*`, no hard-coded host, nginx wiring, entrypoint validation by sourcing `06-csp-config.envsh` in `sh`); `yarn build` OK; `npx playwright test --list` (buyer-web): 104 tests (the new `csp-phone-360` project, 4 tests). A real `vite build` into the e2e cache dir plus `vite preview` with `PREVIEW_CSP=1` returned the policy header over `curl` with the style hash equal to `openssl dgst -sha256 -binary | base64` of the shell style, and the built `index.html` has one external module script, no inline script, no `style=` attribute, no `eval`/`new Function`.
- **Skipped (host only):** `csp.spec.js` run (no Playwright browser here); the Docker image build and the nginx syntax and entrypoint order (no Docker, no nginx binary); a check against a TLS proxy. The first host e2e may find a violation the static checks missed (e.g. a `blob:` download link); the spec lists every one.
- **References Consulted:** `nginx/*`, `Dockerfile`, `vite.config.js`, `build/first-paint.js`, ADR-010, ADR-001 D12–D14, backend ADR-064 D6 (via the SAD note), Storefront SAD §2, §12.
- **Changes:** `nginx/content-security-policy.inc.template`, `nginx/06-csp-config.envsh`, `nginx/security-headers.conf`, `nginx/default.conf.template` (HSTS map, includes), `Dockerfile` (filter, hashes, env docs), `scripts/csp-style-hash.js`, `build/csp.js`, `build/csp.test.js`, `vite.config.js` (`preview.headers`), `playwright.config.js` (CSP build and project), `e2e/csp.spec.js`; ADR-022, SAD §2, §12.
- **Blockers/Decisions:** ASSUMPTIONs of ADR-022 §2 (HSTS value, `form-action`, Permissions-Policy list, no reporting, Zalo host CSP, no preload/COOP).
- **Next:** host e2e of `csp.spec.js` and an image build with `CSP_IMG_ORIGINS`/`CSP_CONNECT_ORIGINS`.

### 2026-12-03 (Session 2, autopilot run 19)
- **Verified:** PASSED on host e2e at 70d60ce (orchestrator, 2026-12-03): buyer-web 112/112, lint clean. The Docker image build, the nginx start and the TLS-proxy check stay host-only.
- **Decisions:** the ASSUMPTIONs of ADR-022 §2 (HSTS value, `form-action`, Permissions-Policy list, no reporting, Zalo CSP, no COOP) are NOT confirmed; their markers stay.

### 2026-12-04 (Session 3, autopilot run 34)
- **Verified:** host scoped gate at `a8bf374` (orchestrator, run 33 merge; `main` = `sandbox/main` = `a8bf374`): `csp.test` 19/19, first-paint 10/10, lint, build. Host log: `logs/host-gate-market-scoped-a8bf374.log` (host path; not readable from this sandbox). Full suite: not run (scoped per testing plan).
- **Decisions:** ADR-033 (HSTS `preload`, confirmed ADR-022 assumptions) is in `main` with this gate.
