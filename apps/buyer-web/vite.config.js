import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// Local settings live in the repository root's local.env (see local.env.example), shared by both apps.
// Real environment variables win. Only VITE_* values reach the bundle, and every one of them is public
// (ADR-001 D13); API_PROXY_TARGET is dev-server config only.
const ROOT_ENV = fileURLToPath(new URL('../../local.env', import.meta.url));
if (existsSync(ROOT_ENV)) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync(ROOT_ENV, 'utf8')))) {
    process.env[key] ??= value;
  }
}

// Vendor code is split from page chunks (ADR-001 D14), so a page change does not invalidate it.
const VENDOR_GROUPS = [
  { name: 'vendor-react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|cookie|set-cookie-parser)[\\/]/ },
  { name: 'vendor-data', test: /[\\/]node_modules[\\/](@tanstack|zustand|use-sync-external-store)[\\/]/ },
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxyTarget = env.API_PROXY_TARGET || 'http://localhost:8081';

  return {
    // Automatic JSX runtime (no `import React`) and Fast Refresh in dev.
    plugins: [react()],
    server: {
      // Same-origin API in dev: /api/* -> backend /*. Anchored, so a route such as /api-help is not proxied.
      proxy: {
        '^/api(/|$)': {
          target: apiProxyTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api(?=\/|$)/, '') || '/',
        },
      },
    },
    build: {
      rolldownOptions: {
        output: { codeSplitting: { groups: VENDOR_GROUPS } },
      },
    },
    test: {
      name: 'buyer-web',
      environment: 'jsdom',
      include: ['src/**/*.test.{js,jsx}'],
      setupFiles: ['src/test/setup.js'],
      restoreMocks: true,
      unstubGlobals: true,
    },
  };
});
