#!/bin/sh
# Runs before the nginx image's template step (20-envsubst-on-templates.sh). Stops the container when
# API_UPSTREAM is missing or malformed, instead of starting a site whose /api cannot work.
set -eu
case "${API_UPSTREAM:-}" in
  http://?*|https://?*) ;;
  *)
    echo "buyer-web: set API_UPSTREAM to the backend base URL, e.g. http://store-api:8081" >&2
    exit 1
    ;;
esac
case "$API_UPSTREAM" in
  */|*[[:space:]]*)
    echo "buyer-web: API_UPSTREAM must not end with / or contain spaces" >&2
    exit 1
    ;;
esac
