import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { findWorkspaces, selectRunnable } from './run-workspaces.js';

const roots = [];

function makeRoot(workspaces, packages = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ws-'));
  roots.push(root);
  writeFileSync(join(root, 'package.json'), JSON.stringify({ workspaces }));
  for (const [dir, manifest] of Object.entries(packages)) {
    mkdirSync(join(root, dir), { recursive: true });
    if (manifest) writeFileSync(join(root, dir, 'package.json'), JSON.stringify(manifest));
  }
  return root;
}

afterEach(() => {
  while (roots.length) rmSync(roots.pop(), { recursive: true, force: true });
});

describe('findWorkspaces', () => {
  it('returns nothing when the workspace folders do not exist yet', () => {
    expect(findWorkspaces(makeRoot(['apps/*', 'packages/*']))).toEqual([]);
  });

  it('lists folders with a package.json in pattern order, then by name, and ignores the rest', () => {
    const root = makeRoot(['packages/*', 'apps/*'], {
      'apps/zalo': { name: 'zalo' },
      'apps/web': { name: 'web', scripts: { build: 'vite build' } },
      'packages/styles': { name: 'styles' },
      'packages/api': { name: 'api' },
      'packages/empty': null,
    });
    expect(findWorkspaces(root).map((ws) => ws.name)).toEqual(['api', 'styles', 'web', 'zalo']);
  });

  it("reads Yarn 1's object form with nohoist", () => {
    const root = makeRoot({ packages: ['packages/*', 'apps/*'], nohoist: ['zalo/vite'] }, {
      'apps/zalo': { name: 'zalo' },
      'packages/api': { name: 'api' },
    });
    expect(findWorkspaces(root).map((ws) => ws.name)).toEqual(['api', 'zalo']);
  });

  it('rejects glob forms it does not support', () => {
    expect(() => findWorkspaces(makeRoot(['apps/**']))).toThrow(/Unsupported workspace pattern/);
  });
});

describe('selectRunnable', () => {
  it('runs only workspaces that define the script', () => {
    const workspaces = [
      { name: 'api', scripts: {} },
      { name: 'web', scripts: { build: 'vite build' } },
    ];
    const { run, skipped } = selectRunnable(workspaces, 'build');
    expect(run.map((ws) => ws.name)).toEqual(['web']);
    expect(skipped.map((ws) => ws.name)).toEqual(['api']);
  });
});
