// Runs one package.json script in every workspace that defines it. Order: the root `workspaces`
// patterns in the order listed (packages before apps), then by name within a pattern.
// Yarn 1's `yarn workspaces run` fails when a workspace lacks the script or when there are no
// workspaces yet, so the root `build` goes through this runner instead (E01-T01).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/**
 * Lists workspaces in pattern order, then by name. Only `dir/*` globs are supported. `workspaces` may be
 * an array or Yarn 1's object form `{ packages, nohoist }` (E01-T06).
 */
export function findWorkspaces(rootDir) {
  const { workspaces = [] } = readJson(join(rootDir, 'package.json'));
  const patterns = Array.isArray(workspaces) ? workspaces : (workspaces.packages ?? []);
  return patterns.flatMap((pattern) => {
    if (!pattern.endsWith('/*') || pattern.slice(0, -2).includes('*')) {
      throw new Error(`Unsupported workspace pattern "${pattern}"; use "<dir>/*".`);
    }
    const parent = join(rootDir, pattern.slice(0, -2));
    if (!existsSync(parent)) return [];
    return readdirSync(parent, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(join(parent, entry.name, 'package.json')))
      .map((entry) => {
        const dir = join(parent, entry.name);
        const manifest = readJson(join(dir, 'package.json'));
        return { dir, name: manifest.name, scripts: manifest.scripts ?? {} };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  });
}

/** Splits workspaces into those that define `script` and those that do not. */
export function selectRunnable(workspaces, script) {
  return {
    run: workspaces.filter((ws) => Object.hasOwn(ws.scripts, script)),
    skipped: workspaces.filter((ws) => !Object.hasOwn(ws.scripts, script)),
  };
}

function main([script]) {
  if (!script) {
    console.error('Usage: node scripts/run-workspaces.js <script>');
    return 2;
  }
  const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const { run, skipped } = selectRunnable(findWorkspaces(rootDir), script);
  for (const ws of skipped) console.log(`skip ${ws.name}: no "${script}" script`);
  if (run.length === 0) {
    console.log(`No workspace defines "${script}"; nothing to run.`);
    return 0;
  }
  for (const ws of run) {
    console.log(`\n> ${ws.name}: yarn run ${script}`);
    const result = spawnSync('yarn', ['run', script], { cwd: ws.dir, stdio: 'inherit' });
    if (result.status !== 0) {
      console.error(`${ws.name}: "${script}" failed (exit ${result.status ?? result.signal}).`);
      return result.status || 1;
    }
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
