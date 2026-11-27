import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BUILDS } from './builds.js';

// Builds each Mini App in BUILDS with the same `vite build` that `zmp deploy` runs.
export default function globalSetup() {
  for (const { www, key, env = {} } of Object.values(BUILDS)) {
    execFileSync('npx', ['vite', 'build', '--outDir', www], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      stdio: 'inherit',
      env: { ...process.env, ...env, VITE_API_BASE_URL: '/api', VITE_STOREFRONT_PUBLISHABLE_KEY: key },
    });
  }
}
