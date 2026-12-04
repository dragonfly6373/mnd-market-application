// The storefront's deployment configuration (ADR-003 D2, D3; Storefront SAD §5.4). Each app passes the
// values it reads from import.meta.env; nothing here reads the environment, so shared-logic stays free of
// build-tool and platform code. Every value is public: it ends up in a bundle.

/** Why the configuration cannot be used. Shown on the configuration error screen; never the key itself. */
export const ConfigProblem = Object.freeze({
  MISSING_KEY: 'missing-key',
  INVALID_KEY: 'invalid-key',
});

const PUBLISHABLE_KEY = /^pk_\S+$/;

/** A storefront publishable key: `pk_` followed by at least one non-space character. */
export const isPublishableKey = (value) => typeof value === 'string' && PUBLISHABLE_KEY.test(value);

/**
 * Checks the configuration once at startup.
 * @param {object} [values]
 * @param {string} [values.publishableKey] VITE_STOREFRONT_PUBLISHABLE_KEY, one per environment (ADR-003 D2)
 * @param {string} [values.baseUrl] VITE_API_BASE_URL; `/api` on the web, an absolute
 *   `https://<API host>/api` in the deployed Mini App (ADR-003 D3)
 * @returns {{ ok: true, publishableKey: string, baseUrl: string } | { ok: false, problem: string }}
 */
export function resolveStorefrontConfig({ publishableKey, baseUrl } = {}) {
  const key = typeof publishableKey === 'string' ? publishableKey.trim() : '';
  if (key === '') return { ok: false, problem: ConfigProblem.MISSING_KEY };
  if (!isPublishableKey(key)) return { ok: false, problem: ConfigProblem.INVALID_KEY };
  const base = typeof baseUrl === 'string' && baseUrl.trim() !== '' ? baseUrl.trim() : '/api';
  return { ok: true, publishableKey: key, baseUrl: base };
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * The web sign-in configuration (ADR-004 D2): the backend's OIDC issuer and this client's ID, both public.
 * Sign-in is optional per environment: without both values, or with an issuer that is not `https` (plain
 * `http` only on this machine), it is unavailable and the rest of the storefront works.
 * @param {{ issuer?: string, clientId?: string }} [values] VITE_OIDC_ISSUER, VITE_OIDC_CLIENT_ID
 * @returns {{ available: true, issuer: string, clientId: string } | { available: false }}
 */
export function resolveSignInConfig({ issuer, clientId } = {}) {
  const id = typeof clientId === 'string' ? clientId.trim() : '';
  if (id === '' || /\s/.test(id) || typeof issuer !== 'string') return { available: false };
  let url;
  try {
    url = new URL(issuer.trim());
  } catch {
    return { available: false };
  }
  const secure = url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));
  if (!secure || url.username || url.password || url.search || url.hash) return { available: false };
  return { available: true, issuer: url.href.replace(/\/$/, ''), clientId: id };
}

/** The Mini App's IAM client ID when none is configured. ASSUMPTION (IAM note 2026-12-05): chosen at registration. */
export const DEFAULT_MINI_APP_CLIENT_ID = 'market-mini-app';

/**
 * The IAM sign-in switch (cutover decisions Q3a, Q3b). OFF unless the value is exactly `true`, so an unset or
 * mistyped variable keeps today's store-api sign-in. ON with an unusable issuer is NOT a silent fallback: the
 * path is `enabled` with `tokenUrl: null`, and signing in reports "unavailable".
 * @param {{ enabled?: string|boolean, issuer?: string, clientId?: string }} [values] VITE_IAM_SIGN_IN,
 *   VITE_IAM_ISSUER, VITE_IAM_MINI_APP_CLIENT_ID
 * @returns {{ enabled: false } | { enabled: true, tokenUrl: string|null, clientId: string }}
 */
export function resolveIamSignInConfig({ enabled, issuer, clientId } = {}) {
  if (!isIamSignInOn(enabled)) return { enabled: false };
  const id = typeof clientId === 'string' && clientId.trim() !== '' ? clientId.trim() : DEFAULT_MINI_APP_CLIENT_ID;
  const resolved = resolveSignInConfig({ issuer, clientId: id });
  return { enabled: true, tokenUrl: resolved.available ? `${resolved.issuer}/oauth2/token` : null, clientId: id };
}

/** Whether the switch is ON (`true` exactly). The web uses it with its own VITE_OIDC_ISSUER and VITE_OIDC_CLIENT_ID. */
export const isIamSignInOn = (value) => value === true || value === 'true';
