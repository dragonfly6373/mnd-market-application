import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import zaloMiniApp from 'zmp-vite-plugin';
import { loadLocalEnv } from '../../scripts/local-env.js';

// Zalo Mini App build (ADR-001 D3). `zmp deploy` runs `vite build` with this file (zmp-cli-core buildApp),
// and zmp-vite-plugin writes www/ with app-config.json listing the CSS, entry, and preload files that the
// Zalo host page loads. The app config is passed in, so the plugin never reads ./app-config.json relative
// to whatever directory a tool runs from.
loadLocalEnv();
const APP_CONFIG = JSON.parse(readFileSync(new URL('./app-config.json', import.meta.url), 'utf8'));

// Vendor code is split from page chunks (ADR-001 D14), as in buyer-web.
const VENDOR_GROUPS = [
  { name: 'vendor-react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|cookie|set-cookie-parser)[\\/]/ },
  { name: 'vendor-data', test: /[\\/]node_modules[\\/](@tanstack|zustand|use-sync-external-store)[\\/]/ },
  { name: 'vendor-zalo', test: /[\\/]node_modules[\\/]zmp-sdk[\\/]/ },
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxyTarget = env.API_PROXY_TARGET || 'http://localhost:8081';

  // The sign-in browser checks only (e2e/builds.js): zmp-sdk gives no tokens outside Zalo, so that one build
  // takes a stand-in. Never set for `zmp deploy` or the storefront build in www/.
  const standIn = process.env.ZMP_SDK_STAND_IN === 'true' ? { 'zmp-sdk/apis': fileURLToPath(new URL('./e2e/zmp-sdk-stand-in.js', import.meta.url)) } : {};

  return {
    plugins: [react(), zaloMiniApp(APP_CONFIG)],
    resolve: { alias: standIn },
    server: {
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
      name: 'buyer-zalo-app',
      environment: 'jsdom',
      include: ['src/**/*.test.{js,jsx}'],
      setupFiles: ['src/test/setup.js'],
      restoreMocks: true,
      unstubGlobals: true,
    },
  };
});
