import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Builds www/ with the same `vite build` that `zmp deploy` runs. VITE_API_BASE_URL is forced so local.env
// never changes what the checks see.
export default function globalSetup() {
  execFileSync('npx', ['vite', 'build'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stdio: 'inherit',
    env: { ...process.env, VITE_API_BASE_URL: '/api' },
  });
}
