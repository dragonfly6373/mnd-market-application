import { describe, expect, it } from 'vitest';
import { ConfigProblem, isPublishableKey, resolveStorefrontConfig } from './storefront-config.js';

const PK = 'pk_3f2c9a1e-0000-4000-8000-000000000000_cHVibGlzaGFibGU';

describe('resolveStorefrontConfig', () => {
  it('accepts a pk_ key and defaults the base URL to /api', () => {
    expect(resolveStorefrontConfig({ publishableKey: PK })).toEqual({ ok: true, publishableKey: PK, baseUrl: '/api' });
    expect(resolveStorefrontConfig({ publishableKey: ` ${PK}\n`, baseUrl: '' })).toEqual({ ok: true, publishableKey: PK, baseUrl: '/api' });
  });

  it('keeps a configured base URL, absolute for the deployed Mini App', () => {
    expect(resolveStorefrontConfig({ publishableKey: PK, baseUrl: 'https://api.example.vn/api' })).toMatchObject({
      ok: true,
      baseUrl: 'https://api.example.vn/api',
    });
  });

  it('reports a missing key', () => {
    for (const publishableKey of [undefined, null, '', '   ', 42]) {
      expect(resolveStorefrontConfig({ publishableKey })).toEqual({ ok: false, problem: ConfigProblem.MISSING_KEY });
    }
    expect(resolveStorefrontConfig()).toEqual({ ok: false, problem: ConfigProblem.MISSING_KEY });
  });

  it('reports a key that is not a publishable key, without echoing it', () => {
    for (const publishableKey of ['sk_3f2c9a1e_secret', 'pk_', 'pk_ has spaces', 'PK_upper', 'not-a-key']) {
      const result = resolveStorefrontConfig({ publishableKey });
      expect(result).toEqual({ ok: false, problem: ConfigProblem.INVALID_KEY });
      expect(JSON.stringify(result)).not.toContain(publishableKey);
    }
  });
});

describe('isPublishableKey', () => {
  it('needs pk_ and at least one more non-space character', () => {
    expect(isPublishableKey(PK)).toBe(true);
    expect(isPublishableKey('pk_x')).toBe(true);
    expect(isPublishableKey('pk_')).toBe(false);
    expect(isPublishableKey(' pk_x')).toBe(false);
    expect(isPublishableKey(undefined)).toBe(false);
  });
});
