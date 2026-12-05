// A stand-in OIDC issuer for the browser checks (ADR-004 tests): the e2e build points VITE_OIDC_ISSUER here,
// and Playwright answers it inside the browser, so no real provider is called. It plays the provider's part
// of Authorization Code with PKCE: discovery, the authorize redirect (straight back, as if the buyer chose
// Google), and the token endpoint, which checks the PKCE verifier against the challenge.
import { createHash } from 'node:crypto';

export const E2E_ISSUER = 'https://id.e2e.test/realms/market';
export const E2E_CLIENT_ID = 'mnd-market-web-e2e';
export const E2E_ID_TOKEN_SUBJECT = 'e2e-buyer-subject';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const b64url = (value) => Buffer.from(value).toString('base64url');

/** An ID token shaped like the provider's; the client does not verify the signature (the backend does). */
function idToken({ nonce }) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: E2E_ISSUER, aud: E2E_CLIENT_ID, sub: E2E_ID_TOKEN_SUBJECT, email: 'buyer@e2e.test', iat: now, exp: now + 3600, ...(nonce ? { nonce } : {}) };
  return `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'e2e' }))}.${b64url(JSON.stringify(claims))}.${b64url('e2e-signature')}`;
}

/**
 * @param {import('@playwright/test').Page} page
 * @returns {{ requests: object[], tokens: string[] }} what the client asked for, and the ID tokens issued
 */
export async function serveOidcIssuer(page) {
  const log = { requests: [], tokens: [] };
  const codes = new Map();
  const refreshTokens = new Set(['e2e-refresh-0']);
  let refreshCount = 0;
  await page.route(`${E2E_ISSUER}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.slice(new URL(E2E_ISSUER).pathname.length);
    if (path === '/.well-known/openid-configuration') {
      return route.fulfill({
        headers: CORS,
        json: {
          issuer: E2E_ISSUER,
          authorization_endpoint: `${E2E_ISSUER}/protocol/openid-connect/auth`,
          token_endpoint: `${E2E_ISSUER}/protocol/openid-connect/token`,
          jwks_uri: `${E2E_ISSUER}/protocol/openid-connect/certs`,
          response_types_supported: ['code'],
          code_challenge_methods_supported: ['S256'],
        },
      });
    }
    if (path === '/protocol/openid-connect/auth') {
      const params = Object.fromEntries(url.searchParams);
      log.requests.push({ kind: 'authorize', params });
      const code = `code-${codes.size + 1}`;
      codes.set(code, { challenge: params.code_challenge, nonce: params.nonce, redirectUri: params.redirect_uri });
      const back = new URL(params.redirect_uri);
      back.search = new URLSearchParams({ code, state: params.state }).toString();
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><script>location.replace(${JSON.stringify(back.href)})</script>` });
    }
    if (path === '/protocol/openid-connect/token' && request.method() === 'POST') {
      const form = Object.fromEntries(new URLSearchParams(request.postData() ?? ''));
      log.requests.push({ kind: 'token', form });
      // The IAM refresh grant (IAM note 2026-12-05): every renewal rotates the token; a spent one is invalid_grant.
      if (form.grant_type === 'refresh_token') {
        if (form.client_id !== E2E_CLIENT_ID || form.client_secret || !refreshTokens.delete(form.refresh_token)) return route.fulfill({ status: 400, headers: CORS, json: { error: 'invalid_grant' } });
        const next = `e2e-refresh-${++refreshCount}`;
        refreshTokens.add(next);
        return route.fulfill({ headers: CORS, json: { access_token: `e2e-access-token-${refreshCount}`, refresh_token: next, token_type: 'Bearer', expires_in: 300, scope: 'openid email' } });
      }
      const issued = codes.get(form.code);
      codes.delete(form.code);
      const verified = issued && form.client_id === E2E_CLIENT_ID && form.redirect_uri === issued.redirectUri && !form.client_secret
        && createHash('sha256').update(form.code_verifier ?? '').digest('base64url') === issued.challenge;
      if (!verified) return route.fulfill({ status: 400, headers: CORS, json: { error: 'invalid_grant' } });
      const token = idToken(issued);
      log.tokens.push(token);
      return route.fulfill({ headers: CORS, json: { id_token: token, access_token: 'e2e-access-token', refresh_token: 'e2e-refresh-0', token_type: 'Bearer', expires_in: 300, scope: 'openid email' } });
    }
    return route.fulfill({ status: 404, headers: CORS, body: 'not found' });
  });
  return log;
}
