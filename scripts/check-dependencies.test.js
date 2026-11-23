import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { checkDependencies, jsImports, sassImports } from './check-dependencies.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const roots = [];
afterEach(() => {
  while (roots.length) rmSync(roots.pop(), { recursive: true, force: true });
});

/** A throwaway monorepo: { 'path/in/root': string | object (written as JSON) }. */
function makeRepo(files) {
  const root = mkdtempSync(join(tmpdir(), 'deps-'));
  roots.push(root);
  const all = { 'package.json': { private: true, workspaces: { packages: ['packages/*', 'apps/*'] } }, ...files };
  for (const [path, content] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof content === 'string' ? content : JSON.stringify(content));
  }
  return root;
}

const manifest = (name, dependencies = {}) => ({ name: `@mnd-market/${name}`, dependencies });
const WORKSPACES = {
  'packages/api-client/package.json': manifest('api-client'),
  'packages/shared-logic/package.json': manifest('shared-logic', { '@mnd-market/api-client': '0.0.0' }),
  'packages/styles/package.json': manifest('styles'),
  'packages/ui/package.json': manifest('ui', { '@mnd-market/shared-logic': '0.0.0', '@mnd-market/styles': '0.0.0' }),
  'apps/buyer-web/package.json': manifest('buyer-web', { '@mnd-market/shared-logic': '0.0.0', '@mnd-market/ui': '0.0.0', '@mnd-market/styles': '0.0.0' }),
  'apps/buyer-zalo-app/package.json': manifest('buyer-zalo-app', { '@mnd-market/shared-logic': '0.0.0', '@mnd-market/ui': '0.0.0' }),
};

describe('the real repository', () => {
  it('follows the dependency direction of SAD §2 and ADR-002 D3', () => {
    expect(checkDependencies(REPO)).toEqual([]);
  });
});

describe('checkDependencies', () => {
  it('accepts every allowed edge, and ignores import-like text in comments and strings', () => {
    const root = makeRepo({
      ...WORKSPACES,
      'packages/shared-logic/src/index.js': "import { createApiClient } from '@mnd-market/api-client';\nimport { create } from 'zustand';\n// import x from '@mnd-market/ui';\nexport const s = \"import y from '@mnd-market/buyer-web'\";\n",
      'packages/shared-logic/src/x.test.js': "import { renderToStaticMarkup } from 'react-dom/server';\nimport { it } from 'vitest';\n",
      'packages/ui/src/a.jsx': "import { ErrorKind } from '@mnd-market/shared-logic';\nimport { createPortal } from 'react-dom';\n",
      'packages/ui/src/a.test.jsx': "import { axeViolations } from '@mnd-market/ui/testing';\n",
      'packages/ui/src/styles/_a.scss': '@use "@mnd-market/styles/mixins" as mx;\n// @use "@mnd-market/styles";\n/* @use "@mnd-market/ui/styles"; */\n',
      'apps/buyer-web/src/main.jsx': "import { initSharedLogic } from '@mnd-market/shared-logic';\nimport { Icon } from '@mnd-market/ui';\nimport { RouterProvider } from 'react-router';\nimport './styles/main.scss';\nconst page = () => import('./pages/Home.jsx');\n",
      'apps/buyer-web/src/styles/main.scss': '@use "@mnd-market/styles";\n@use "@mnd-market/ui/styles" as ui-styles;\n@use "layout";\n',
      'apps/buyer-zalo-app/src/platform.js': "import { nativeStorage } from 'zmp-sdk/apis';\n",
    });
    expect(checkDependencies(root)).toEqual([]);
  });

  it('reports each deliberate bad import by file, line, and rule', () => {
    const root = makeRepo({
      ...WORKSPACES,
      'packages/api-client/src/client.js': "import { create } from 'zustand';\n",
      'packages/shared-logic/src/bad.js': "import { Icon } from '@mnd-market/ui';\nimport { createRoot } from 'react-dom/client';\nimport { nativeStorage } from 'zmp-sdk/apis';\n",
      'packages/ui/src/bad.jsx': "import { useApiClient, ErrorKind } from '@mnd-market/shared-logic';\nimport { Link } from 'react-router';\nimport { get } from '@mnd-market/api-client';\n",
      'packages/ui/src/styles/_bad.scss': '@use "@mnd-market/styles";\n',
      'apps/buyer-web/src/bad.jsx': [
        "import { createApiClient } from '@mnd-market/api-client';",
        "import { useQuery } from '@tanstack/react-query';",
        "import { App } from '@mnd-market/buyer-zalo-app';",
        "import { axeViolations } from '@mnd-market/ui/testing';",
        "import { routes } from '../../buyer-zalo-app/src/routes.jsx';",
        "import { nativeStorage } from 'zmp-sdk/apis';",
        "export * from '@mnd-market/shared-logic';",
        '',
      ].join('\n'),
    });
    const found = checkDependencies(root).map(({ file, line, rule }) => `${file}:${line} ${rule}`);
    expect(found.sort()).toEqual(
      [
        'packages/api-client/src/client.js:1 api-client-standalone',
        'packages/shared-logic/src/bad.js:1 workspace-direction',
        'packages/shared-logic/src/bad.js:2 react-dom-in-ui-and-apps-only',
        'packages/shared-logic/src/bad.js:3 zmp-sdk-in-zalo-app-only',
        'packages/ui/src/bad.jsx:1 ui-shared-logic-constants-only',
        'packages/ui/src/bad.jsx:2 router-in-apps-only',
        'packages/ui/src/bad.jsx:3 workspace-direction',
        'packages/ui/src/styles/_bad.scss:1 sass-direction',
        'apps/buyer-web/src/bad.jsx:1 workspace-direction',
        'apps/buyer-web/src/bad.jsx:2 apps-use-shared-logic',
        'apps/buyer-web/src/bad.jsx:3 no-app-imports',
        'apps/buyer-web/src/bad.jsx:4 ui-testing-in-tests-only',
        'apps/buyer-web/src/bad.jsx:5 stays-in-workspace',
        'apps/buyer-web/src/bad.jsx:6 zmp-sdk-in-zalo-app-only',
      ].sort(),
    );
  });

  it('checks declared dependencies and flags a workspace that has no role', () => {
    const root = makeRepo({
      ...WORKSPACES,
      'apps/buyer-web/package.json': manifest('buyer-web', { '@mnd-market/api-client': '0.0.0', '@mnd-market/buyer-zalo-app': '0.0.0' }),
      'packages/api-client/package.json': { name: '@mnd-market/api-client', peerDependencies: { '@mnd-market/shared-logic': '0.0.0' } },
      'packages/extra/package.json': manifest('extra'),
    });
    const found = checkDependencies(root).map(({ file, rule, message }) => `${file} ${rule} ${message}`);
    expect(found).toEqual([
      'packages/api-client/package.json manifest-direction api-client may not declare "@mnd-market/shared-logic" in peerDependencies',
      expect.stringMatching(/^packages\/extra\/package.json unknown-workspace /),
      'apps/buyer-web/package.json manifest-direction app may not declare "@mnd-market/api-client" in dependencies',
      'apps/buyer-web/package.json manifest-direction app may not declare "@mnd-market/buyer-zalo-app" in dependencies',
    ]);
  });

  it('reports a file it cannot parse instead of skipping it', () => {
    const root = makeRepo({ ...WORKSPACES, 'packages/ui/src/broken.jsx': 'import { from;\n' });
    expect(checkDependencies(root).map((v) => v.rule)).toEqual(['parse-error']);
  });
});

describe('import extraction', () => {
  it('finds static, re-export, dynamic, and require imports with their names', () => {
    const imports = jsImports("import a, { b as c } from 'x';\nexport { d } from 'y';\nexport * from 'z';\nconst e = import('w');\nconst f = require('v');\n");
    expect(imports.map(({ specifier, line, names, namespace }) => [specifier, line, names, namespace])).toEqual([
      ['x', 1, ['b'], true],
      ['y', 2, ['d'], false],
      ['z', 3, [], true],
      ['w', 4, [], true],
      ['v', 5, [], true],
    ]);
  });

  it('reads Sass @use and @forward, skipping comments', () => {
    expect(sassImports('@use "a";\n@forward \'b\';\n// @use "c";\n/*\n@use "d";\n*/\n@use "e" as e;\n')).toEqual([
      { specifier: 'a', line: 1 },
      { specifier: 'b', line: 2 },
      { specifier: 'e', line: 7 },
    ]);
  });
});
