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
