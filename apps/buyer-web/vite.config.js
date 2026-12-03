import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { loadLocalEnv } from '../../scripts/local-env.js';
import { readFileSync } from 'node:fs';
import { renderPolicy, styleSources } from './build/csp.js';
import { firstPaint } from './build/first-paint.js';

// Local settings come from the repository root's local.env (scripts/local-env.js); real environment
// variables win. Only VITE_* values reach the bundle; API_PROXY_TARGET is dev-server config only.
loadLocalEnv();

// Vendor code is split from page chunks (ADR-001 D14), so a page change does not invalidate it.
const VENDOR_GROUPS = [
  { name: 'vendor-react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|cookie|set-cookie-parser)[\\/]/ },
  { name: 'vendor-data', test: /[\\/]node_modules[\\/](@tanstack|zustand|use-sync-external-store)[\\/]/ },
];

function previewPolicy(env) {
  const html = readFileSync(`${env.PREVIEW_OUT_DIR || 'dist'}/index.html`, 'utf8');
  return renderPolicy({ CSP_STYLE_SOURCES: styleSources(html), CSP_IMG_ORIGINS: env.CSP_IMG_ORIGINS ?? '', CSP_CONNECT_ORIGINS: env.CSP_CONNECT_ORIGINS ?? '' });
}

export default defineConfig(({ mode, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxyTarget = env.API_PROXY_TARGET || 'http://localhost:8081';

  return {
    // Automatic JSX runtime (no `import React`) and Fast Refresh in dev. firstPaint inlines the shell CSS
    // and makes the main stylesheet non-blocking (ADR-010).
    plugins: [react(), firstPaint()],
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
    // Browser checks of the Content-Security-Policy (ADR-022 D5): with PREVIEW_CSP=1 `vite preview` sends the policy
    // nginx would, rendered from the same template, for the built page in the output directory.
    preview: isPreview && env.PREVIEW_CSP === '1' ? { headers: { 'Content-Security-Policy': previewPolicy(env) } } : {},
    build: {
      rolldownOptions: {
        output: { codeSplitting: { groups: VENDOR_GROUPS } },
      },
    },
    test: {
      name: 'buyer-web',
      environment: 'jsdom',
      include: ['src/**/*.test.{js,jsx}', 'build/**/*.test.js'],
      setupFiles: ['src/test/setup.js'],
      restoreMocks: true,
      unstubGlobals: true,
    },
  };
});
