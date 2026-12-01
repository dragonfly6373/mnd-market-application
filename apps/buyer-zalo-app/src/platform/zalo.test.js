import { describe, expect, it, vi } from 'vitest';
import { miniAppBasename, readLocationToken, selectStorage } from './zalo.js';

describe('miniAppBasename', () => {
  it('serves a production build under /zapps/<APP_ID>', () => {
    expect(miniAppBasename({ isProduction: true, search: '', appId: '2694676610710719418' })).toBe('/zapps/2694676610710719418');
  });

  it.each(['DEVELOPMENT', 'TESTING', 'TESTING_LOCAL'])('uses /zapps/<APP_ID> in the Zalo %s environment', (env) => {
    expect(miniAppBasename({ isProduction: false, search: `?env=${env}`, appId: '42' })).toBe('/zapps/42');
  });

  it('serves the local dev server at the root, or at window.BASE_PATH', () => {
    expect(miniAppBasename({ isProduction: false, search: '', appId: '42' })).toBe('');
    expect(miniAppBasename({ isProduction: false, search: '?env=OTHER', appId: '42', basePath: '/preview' })).toBe('/preview');
  });

  it('never builds /zapps/undefined when Zalo has not set APP_ID', () => {
    expect(miniAppBasename({ isProduction: true, search: '', appId: undefined })).toBe('');
  });

  it('encodes the app ID into one path segment', () => {
    expect(miniAppBasename({ isProduction: true, search: '', appId: 'a/b' })).toBe('/zapps/a%2Fb');
  });
});

describe('selectStorage', () => {
  it('uses Zalo native storage when it answers', () => {
    const native = { getStorageInfo: vi.fn(() => ({})), getItem() {}, setItem() {}, removeItem() {} };
    expect(selectStorage(native)).toBe(native);
  });

  it('falls back to the default (localStorage) outside Zalo, where zmp-sdk throws', () => {
    const native = { getStorageInfo: () => { throw new Error('getStorageInfo not found'); } };
    expect(selectStorage(native)).toBeUndefined();
  });

  it('falls back with the real zmp-sdk outside Zalo (jsdom)', () => {
    expect(selectStorage()).toBeUndefined();
  });
});

describe('readLocationToken (E02-T15)', () => {
  it('returns the token, or null when Zalo gives an empty one (outside the Zalo app, its development environment)', async () => {
    await expect(readLocationToken(async () => ({ token: 'zloc_1' }))).resolves.toBe('zloc_1');
    await expect(readLocationToken(async () => ({ token: '' }))).resolves.toBeNull();
    await expect(readLocationToken(async () => ({}))).resolves.toBeNull();
  });

  it('marks a declined prompt as denied, and passes any other Zalo error on', async () => {
    await expect(readLocationToken(async () => Promise.reject(Object.assign(new Error('User denied'), { code: -2002 })))).rejects.toEqual({ denied: true });
    const limit = Object.assign(new Error('Request limit exceeded'), { code: -1409 });
    await expect(readLocationToken(async () => Promise.reject(limit))).rejects.toBe(limit);
  });
});
