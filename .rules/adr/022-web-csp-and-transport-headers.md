# ADR-022: Content-Security-Policy and Transport Headers for the Web Image

**Status:** APPROVED (autopilot, 2026-12-03). The decision to build it is the **user decision 2026-12-03** (decision 16: "UNPARK Option 1, CSP and TLS policies for the web image, as a foundational security task"). The design choices and every value marked ASSUMPTION are autopilot's and wait for the user.
**Date:** 2026-12-03
**Scope:** The `buyer-web` production image (`apps/buyer-web/Dockerfile`, nginx): its Content-Security-Policy, transport headers, the runtime configuration of the origins, the expected TLS setup, and the proof. Replaces the "Not yet decided" CSP and TLS items of Storefront SAD §2 (container image). Not in scope: the Zalo Mini App (D6), TLS termination itself (D4).
**Backend records relied on:** backend ADR-064 D6 (the listing and stall photo host is one fixed `https` origin per environment, `store.media.public-base-url`, `STORE_MEDIA_PUBLIC_BASE_URL`; `Cross-Origin-Resource-Policy: cross-origin`); backend ADR-048 D3, D4 (same-origin `/api`, so `connect-src 'self'` covers the API); the IAM decision of 2026-12-03 (a TLS-terminating proxy in front of the services). No new backend request.
**Tasks:** [E06-T01](../tasks/completed/E06-T01-web-csp-and-transport-headers.md) ([Epic 06](../tasks/completed/06-web-security-headers.md))

---

## 1. Decisions

| # | Decision | Detail |
|---|---|---|
| D1 | One policy file, rendered at start-up | `nginx/content-security-policy.inc.template` holds the one `add_header Content-Security-Policy` line. The nginx image renders it with envsubst (`NGINX_ENVSUBST_FILTER="^(API\|CSP)_"`) into `conf.d/content-security-policy.inc` (a name `nginx.conf` does not load by itself); both site locations include it next to `security-headers.conf`. Directives: `default-src 'self'; script-src 'self'; style-src 'self' <inline-style hash>; img-src 'self' $CSP_IMG_ORIGINS; font-src 'self'; connect-src 'self' $CSP_CONNECT_ORIGINS; worker-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`. No `unsafe-inline`, no `unsafe-eval`, no wildcard, no data: or blob: source: the build emits no inline script and no `style=` attribute, the only inline style is the ADR-010 shell, and the QR code is drawn and downloaded without an `<img>` data URL. |
| D2 | The inline shell style is allowed by hash | ADR-010 D2 inlines one `<style data-shell>`. The image build runs `scripts/csp-style-hash.js` on `dist/index.html` and bakes `/etc/nginx/csp-style-hashes`; `06-csp-config.envsh` turns it into `CSP_STYLE_SOURCES`. The container refuses to start without a hash (the shell would be blocked). A change of the shell CSS changes the hash by itself, with no manual step. |
| D3 | Origins are configuration, never code | `CSP_IMG_ORIGINS` (the origin of `STORE_MEDIA_PUBLIC_BASE_URL`) and `CSP_CONNECT_ORIGINS` (the OIDC issuer origin, `VITE_OIDC_ISSUER`'s) are space-separated run-time variables of the container. `06-csp-config.envsh` accepts only `https://host[:port]` or `http://localhost[:port]` (development); a path, a wildcard, a quote, a semicolon or plain `http` stops the container with a message. Empty `CSP_IMG_ORIGINS` starts with a warning (photos would be blocked). A unit test asserts that the template names no host. `form-action` is `'self'` only: the OIDC sign-in redirect is a navigation (`location.assign`), which `form-action` does not govern, so the provider origin stays out of it. |
| D4 | Transport headers and the TLS setup | `security-headers.conf` (every site location) adds `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` (old browsers; `frame-ancestors` is the modern one), `Permissions-Policy: camera=(), microphone=(), payment=(), usb=(), geolocation=(self)` and `Strict-Transport-Security` only when the request arrived over TLS (`map $forwarded_proto $hsts`: the proxy's `X-Forwarded-Proto: https`; an empty value makes nginx omit the header, so a plain-HTTP e2e or development run never gets HSTS). **Expected deployment:** a TLS-terminating proxy or load balancer in front (as the IAM decision of 2026-12-03) forwards to the container's port 8080 and sets `X-Forwarded-Proto: https` and `X-Forwarded-Host`; the container itself speaks plain HTTP and holds no certificate or key. Certificates, redirect from `http` to `https`, protocol and cipher policy (TLS 1.2 or newer) belong to that proxy and are a deployment concern the image cannot test. API responses keep only the backend's headers (SAD §2). |
| D5 | The proof | `e2e/csp.spec.js` (Playwright project `csp-phone-360`) serves the production build with exactly the header nginx would send (`vite preview` with `PREVIEW_CSP=1`, `build/csp.js` renders the same template) and fails on any `securitypolicyviolation` event, console error or blocked request on: the shell, the stall page with photos from the media origin, cart, sign-in through the OIDC stand-in, checkout, and the VietQR payment. A negative test proves an inline script, a foreign image and a foreign `fetch` are blocked. Vitest checks the rendered directives, the nginx wiring and the entrypoint script's validation. Not testable without Docker and nginx here: the nginx syntax and the entrypoint order (host check, see the task ledger). |
| D6 | The Zalo Mini App | Zalo serves the Mini App from its own host page and origin; the image sets nothing for it, and an app cannot send headers. What applies is Zalo's policy, which this repository does not control or document. The Mini App build is kept CSP-clean on the same terms as the web build (no inline script, no `eval`, self-hosted font), and the API base must be an absolute `https` origin (ADR-003 D3). **ASSUMPTION (needs user confirmation):** that Zalo's host allows the backend API and media origins and the self-hosted assets; verify on a real Zalo client with the host device testing of the parked Option 4. |
| D7 | Violation reporting | No `report-uri` or `report-to` in phase 1: a report endpoint is a backend request and a place where URLs (which can hold order IDs) could be sent. Violations are found by the e2e and by the browser console. |

## 2. ASSUMPTIONs (need user confirmation)

1. **HSTS value:** `max-age=31536000; includeSubDomains`, no `preload`. Alternative: a short max-age first (a week) while the TLS proxy is new, then a year.
2. **`form-action 'self'`** without the OIDC issuer: right while sign-in is a redirect; add the issuer origin if a provider needs a form post.
3. **`Permissions-Policy`** list: `geolocation=(self)` is kept because "Gần tôi" asks for the position on tap; the rest are denied.
4. **No CSP reporting** (D7) in phase 1.
5. **Zalo host CSP** (D6).
6. **Preload and COOP/COEP:** `Cross-Origin-Opener-Policy` and the HSTS preload list are not set.

## 3. Deferred and Rejected

- **Deferred:** CSP reporting endpoint (D7); a CSP `Report-Only` rollout phase on a deployed environment; `Cross-Origin-Opener-Policy`; Subresource Integrity (the assets are same-origin and hashed); moving TLS into the image.
- **Rejected:** `unsafe-inline` for styles (a hash is enough); a `<meta>` CSP (cannot carry `frame-ancestors`, and the image has real headers); hard-coded production hosts in the template; a wildcard media origin.

## 4. Tasks Authorized

[E06-T01](../tasks/completed/E06-T01-web-csp-and-transport-headers.md).
