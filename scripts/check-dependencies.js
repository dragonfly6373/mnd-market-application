// Dependency-direction check (E01-T07): enforces Storefront SAD §2 as amended by ADR-002 D3 over every
// workspace's src/ (JavaScript parsed with espree, Sass @use/@forward) and its package.json. `yarn test`
// runs it through check-dependencies.test.js; `yarn check:deps` prints the violations directly.
//
// To add a workspace or allow a new edge, change ADR-002 D3 / SAD §2 first, then the tables below.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'espree';
import { findWorkspaces } from './run-workspaces.js';

const SCOPE = '@mnd-market/';
const SOURCE_FILE = /\.(js|jsx|scss)$/;
const TEST_FILE = /\.test\.(js|jsx)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'www', 'coverage', 'test-results']);

/** Workspace short name → its role. Apps share one rule set. A workspace not listed here is a violation. */
export const ROLES = {
  'api-client': 'api-client',
  'shared-logic': 'shared-logic',
  styles: 'styles',
  ui: 'ui',
  'buyer-web': 'app',
  'buyer-zalo-app': 'app',
};

/** Role → the workspaces its JavaScript may import, and the `@mnd-market/…` Sass URLs it may @use/@forward. */
export const ALLOWED = {
  'api-client': { js: [], sass: [] },
  'shared-logic': { js: ['api-client'], sass: [] },
  styles: { js: [], sass: [] },
  ui: { js: ['shared-logic'], sass: ['@mnd-market/styles/mixins', '@mnd-market/styles/breakpoints'] },
  app: {
    js: ['shared-logic', 'ui'],
    sass: ['@mnd-market/styles', '@mnd-market/styles/critical', '@mnd-market/styles/mixins', '@mnd-market/styles/breakpoints', '@mnd-market/ui/styles'],
  },
};

const isApp = (name) => ROLES[name] === 'app';

/** The workspace short name a `@mnd-market/<name>[/sub]` specifier points at, or null. */
function targetWorkspace(specifier) {
  return specifier.startsWith(SCOPE) ? specifier.slice(SCOPE.length).split('/')[0] : null;
}

/** Every import in a JS/JSX source: { specifier, line, names, namespace }. */
export function jsImports(code) {
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true }, loc: true });
  const found = [];
  const visit = (node) => {
    if (!node || typeof node.type !== 'string') return;
    const source = node.source;
    if ((node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') && source) {
      const specifiers = node.specifiers ?? [];
      found.push({
        specifier: source.value,
        line: node.loc.start.line,
        names: specifiers.filter((s) => s.type === 'ImportSpecifier' || s.type === 'ExportSpecifier').map((s) => (s.imported ?? s.local).name),
        namespace: node.type === 'ExportAllDeclaration' || specifiers.some((s) => s.type === 'ImportNamespaceSpecifier' || s.type === 'ImportDefaultSpecifier'),
      });
    } else if (node.type === 'ImportExpression' && node.source.type === 'Literal') {
      found.push({ specifier: node.source.value, line: node.loc.start.line, names: [], namespace: true });
    } else if (node.type === 'CallExpression' && node.callee.name === 'require' && node.arguments[0]?.type === 'Literal') {
      found.push({ specifier: node.arguments[0].value, line: node.loc.start.line, names: [], namespace: true });
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'parent' || key === 'loc' || key === 'range') continue;
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object') visit(value);
    }
  };
  visit(ast);
  return found;
}

/** Every @use/@forward URL in a Sass source, ignoring comments: { specifier, line }. */
export function sassImports(code) {
  const lines = code.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' ')).split('\n');
  const found = [];
  lines.forEach((text, index) => {
    const line = text.replace(/(^|\s)\/\/.*$/, '');
    for (const match of line.matchAll(/@(?:use|forward)\s+["']([^"']+)["']/g)) found.push({ specifier: match[1], line: index + 1 });
  });
  return found;
}

function sourceFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : sourceFiles(join(dir, entry.name));
    return SOURCE_FILE.test(entry.name) ? [join(dir, entry.name)] : [];
  });
}

/** Rules for one JavaScript import; returns [rule, message] pairs. */
function checkJsImport(name, role, imp, isTest) {
  const problems = [];
  const { specifier } = imp;
  const target = targetWorkspace(specifier);
  if (target !== null) {
    if (isApp(target)) {
      problems.push(['no-app-imports', `imports the app "${specifier}"; apps never import each other or get imported`]);
    } else if (target !== name && !ALLOWED[role].js.includes(target)) {
      problems.push(['workspace-direction', `${role} may not import "${specifier}" (allowed: ${ALLOWED[role].js.join(', ') || 'none'})`]);
    }
    if (specifier === '@mnd-market/ui/testing' && !isTest) {
      problems.push(['ui-testing-in-tests-only', '"@mnd-market/ui/testing" is for test files only']);
    }
    if (role === 'ui' && target === 'shared-logic') {
      const bad = imp.namespace ? ['* (namespace or default)'] : imp.names.filter((n) => /^use[A-Z]/.test(n) || /Provider$/.test(n));
      if (bad.length) problems.push(['ui-shared-logic-constants-only', `ui may import only constants and helpers from shared-logic, not ${bad.join(', ')}`]);
    }
    return problems;
  }
  if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('node:')) return problems;
  const pkg = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
  if (role === 'api-client' && !isTest) problems.push(['api-client-standalone', `api-client imports no library ("${specifier}")`]);
  if (pkg === 'zmp-sdk' && name !== 'buyer-zalo-app') problems.push(['zmp-sdk-in-zalo-app-only', '"zmp-sdk" belongs to buyer-zalo-app only']);
  if (pkg === 'react-router' && role !== 'app') problems.push(['router-in-apps-only', '"react-router" belongs to the apps only']);
  if (pkg === 'react-dom' && role !== 'app' && role !== 'ui' && !isTest) {
    problems.push(['react-dom-in-ui-and-apps-only', 'only ui and the apps render React DOM']);
  }
  if (role === 'app' && (pkg === '@tanstack/react-query' || pkg === 'zustand')) {
    problems.push(['apps-use-shared-logic', `apps use "${pkg}" only through @mnd-market/shared-logic`]);
  }
  return problems;
}

function checkSassImport(role, imp) {
  const { specifier } = imp;
  if (!specifier.startsWith(SCOPE) && !specifier.startsWith('pkg:')) return [];
  const url = specifier.replace(/^pkg:/, '');
  if (ALLOWED[role].sass.includes(url)) return [];
  return [['sass-direction', `${role} may not @use "${specifier}" (allowed: ${ALLOWED[role].sass.join(', ') || 'none'})`]];
}

/**
 * Checks every workspace under rootDir.
 * @returns {{ file: string, line: number, rule: string, message: string }[]} violations, file paths relative to rootDir
 */
export function checkDependencies(rootDir) {
  const violations = [];
  const report = (file, line, rule, message) => violations.push({ file: relative(rootDir, file).split(sep).join('/'), line, rule, message });

  for (const ws of findWorkspaces(rootDir)) {
    const manifestFile = join(ws.dir, 'package.json');
    const name = ws.name?.startsWith(SCOPE) ? ws.name.slice(SCOPE.length) : ws.name;
    const role = ROLES[name];
    if (!role) {
      report(manifestFile, 1, 'unknown-workspace', `"${ws.name}" has no role in scripts/check-dependencies.js (add it with an ADR)`);
      continue;
    }

    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    const sassTargets = ALLOWED[role].sass.map(targetWorkspace);
    for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
      for (const dep of Object.keys(manifest[field] ?? {})) {
        const target = targetWorkspace(dep);
        if (target === null || target === name) continue;
        if (isApp(target) || !(ALLOWED[role].js.includes(target) || sassTargets.includes(target))) {
          report(manifestFile, 1, 'manifest-direction', `${role} may not declare "${dep}" in ${field}`);
        }
      }
    }

    const srcDir = join(ws.dir, 'src');
    for (const file of sourceFiles(srcDir)) {
      const code = readFileSync(file, 'utf8');
      if (file.endsWith('.scss')) {
        for (const imp of sassImports(code)) for (const [rule, message] of checkSassImport(role, imp)) report(file, imp.line, rule, message);
        continue;
      }
      const isTest = TEST_FILE.test(file);
      let imports;
      try {
        imports = jsImports(code);
      } catch (error) {
        report(file, error.lineNumber ?? 1, 'parse-error', String(error.message));
        continue;
      }
      for (const imp of imports) {
        if (imp.specifier.startsWith('.')) {
          const resolved = resolve(dirname(file), imp.specifier);
          if (resolved !== ws.dir && !resolved.startsWith(ws.dir + sep)) {
            report(file, imp.line, 'stays-in-workspace', `"${imp.specifier}" leaves ${relative(rootDir, ws.dir)}; import other workspaces by package name`);
          }
          continue;
        }
        for (const [rule, message] of checkJsImport(name, role, imp, isTest)) report(file, imp.line, rule, message);
      }
    }
  }
  return violations;
}

const ROOT = fileURLToPath(new URL('..', import.meta.url));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const violations = checkDependencies(ROOT);
  for (const v of violations) console.error(`${v.file}:${v.line}  ${v.rule}  ${v.message}`);
  console.log(violations.length ? `${violations.length} dependency violation(s).` : 'Dependency direction OK.');
  process.exitCode = violations.length ? 1 : 0;
}
