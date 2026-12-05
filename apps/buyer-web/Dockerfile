# syntax=docker/dockerfile:1
# check=skip=SecretsUsedInArgOrEnv
# (Docker flags ARGs named *_KEY. The storefront publishable key is public by design, ADR-003 D2, D13 of
# ADR-001; the rule against secrets in build arguments below still holds.)
#
# buyer-web production image: the Vite build served by Nginx, with /api forwarded to the backend
# (Storefront SAD §2, §3; backend ADR-048 D3, D4). The Zalo Mini App is not served from here: Zalo hosts
# it (`zmp deploy`).
#
# Build from the repository root (the Yarn workspaces need the whole monorepo):
#   docker build -f apps/buyer-web/Dockerfile \
#     --build-arg VITE_STOREFRONT_PUBLISHABLE_KEY=pk_... -t mnd-market/buyer-web .
# With IAM sign-in (default OFF), add: --build-arg VITE_IAM_SIGN_IN=true --build-arg VITE_OIDC_ISSUER=https://<IAM host>
#   --build-arg VITE_OIDC_CLIENT_ID=market-web
# Run:
#   docker run --rm -p 8080:8080 -e API_UPSTREAM=http://<backend host>:8081 \
#     -e CSP_IMG_ORIGINS=https://<media host> -e CSP_CONNECT_ORIGINS=https://<OIDC issuer host> mnd-market/buyer-web
# CSP_IMG_ORIGINS (the backend STORE_MEDIA_PUBLIC_BASE_URL origin) and CSP_CONNECT_ORIGINS (the OIDC issuer origin)
# are runtime values for the Content-Security-Policy (ADR-022); TLS is terminated in front of the container.
#
# VITE_* values are compiled into the JavaScript, so they are build arguments, and every one is public
# (ADR-001 D13). Never pass a secret as a build argument: build arguments stay readable in the image
# history.

ARG NODE_IMAGE=node:22-bookworm-slim
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.28-alpine

FROM ${NODE_IMAGE} AS build
WORKDIR /repo
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    CI=1

# Dependencies first, so this layer is reused until a manifest or the lockfile changes. Every workspace
# manifest is needed, or the frozen lockfile would not match.
COPY package.json yarn.lock ./
COPY packages/api-client/package.json packages/api-client/
COPY packages/shared-logic/package.json packages/shared-logic/
COPY packages/styles/package.json packages/styles/
COPY packages/ui/package.json packages/ui/
COPY apps/buyer-web/package.json apps/buyer-web/
COPY apps/buyer-zalo-app/package.json apps/buyer-zalo-app/
RUN yarn install --frozen-lockfile --non-interactive --network-timeout 600000

COPY scripts/ scripts/
COPY packages/ packages/
COPY apps/buyer-web/ apps/buyer-web/

# The storefront key (ADR-003 D2) and the same-origin API base (ADR-003 D3). The build fails without a
# pk_ key, rather than producing an image that only shows the configuration error screen.
ARG VITE_STOREFRONT_PUBLISHABLE_KEY
ARG VITE_API_BASE_URL=/api
# The IAM sign-in path (ADR-036 D3, D4), all public values. Empty by default, which keeps the switch OFF and the
# image as it was. A build ARG is in the environment of the RUN below, which is where Vite reads it. With the
# switch `true`, VITE_OIDC_ISSUER is the IAM issuer and VITE_OIDC_CLIENT_ID is market-web. (VITE_IAM_ISSUER and
# VITE_IAM_MINI_APP_CLIENT_ID belong to the Zalo Mini App build, not to this image.)
ARG VITE_IAM_SIGN_IN=
ARG VITE_OIDC_ISSUER=
ARG VITE_OIDC_CLIENT_ID=
RUN case "$VITE_STOREFRONT_PUBLISHABLE_KEY" in \
      pk_?*) ;; \
      *) echo 'Set --build-arg VITE_STOREFRONT_PUBLISHABLE_KEY=pk_... (the storefront publishable key, ADR-003 D2).' >&2; exit 1 ;; \
    esac \
 && yarn workspace @mnd-market/buyer-web build \
 && node apps/buyer-web/scripts/csp-style-hash.js apps/buyer-web/dist/index.html > /csp-style-hashes

FROM ${NGINX_IMAGE}
# The backend that /api/* is forwarded to, e.g. http://store-api:8081 or https://api.example.vn. Required
# at run time; the container refuses to start without it.
ENV API_UPSTREAM="" \
    NGINX_ENVSUBST_FILTER="^(API|CSP)_"
COPY --chmod=0755 apps/buyer-web/nginx/05-check-api-upstream.sh apps/buyer-web/nginx/06-csp-config.envsh /docker-entrypoint.d/
COPY apps/buyer-web/nginx/security-headers.conf apps/buyer-web/nginx/api-proxy.conf /etc/nginx/snippets/
COPY apps/buyer-web/nginx/default.conf.template apps/buyer-web/nginx/content-security-policy.inc.template /etc/nginx/templates/
COPY --from=build /csp-style-hashes /etc/nginx/csp-style-hashes
COPY --from=build /repo/apps/buyer-web/dist/ /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
