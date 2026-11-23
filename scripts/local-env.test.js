import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadLocalEnv } from './local-env.js';

const dirs = [];
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

function envFile(text) {
  const dir = mkdtempSync(join(tmpdir(), 'env-'));
  dirs.push(dir);
  const file = join(dir, 'local.env');
  writeFileSync(file, text);
  return file;
}

describe('loadLocalEnv', () => {
  it('adds missing keys and never overrides a real environment variable', () => {
    const env = { VITE_API_BASE_URL: '/from-shell' };
    const file = envFile('# comment\nVITE_API_BASE_URL=/api\nAPI_PROXY_TARGET=http://localhost:8081\n');
    expect(loadLocalEnv(file, env)).toEqual(['API_PROXY_TARGET']);
    expect(env).toEqual({ VITE_API_BASE_URL: '/from-shell', API_PROXY_TARGET: 'http://localhost:8081' });
  });

  it('does nothing when the file does not exist', () => {
    const env = {};
    expect(loadLocalEnv(join(tmpdir(), 'no-such-dir-e01t06', 'local.env'), env)).toEqual([]);
    expect(env).toEqual({});
  });
});
