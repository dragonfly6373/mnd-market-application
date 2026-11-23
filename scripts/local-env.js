// Loads the repository root's local.env (see local.env.example) into process.env for the apps' Vite
// configs (E01-T05, E01-T06). Real environment variables win. Only VITE_* values reach a bundle, and
// every one of them is public (ADR-001 D13).
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export const ROOT_LOCAL_ENV = new URL('../local.env', import.meta.url);

/** @returns {string[]} the keys it set (keys already in `env` are left alone) */
export function loadLocalEnv(file = ROOT_LOCAL_ENV, env = process.env) {
  if (!existsSync(file)) return [];
  const set = [];
  for (const [key, value] of Object.entries(parseEnv(readFileSync(file, 'utf8')))) {
    if (env[key] === undefined) {
      env[key] = value;
      set.push(key);
    }
  }
  return set;
}
