import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

// Serves the built Mini App inside the browser the way the Zalo host does: every page under
// /zapps/<APP_ID>/ is a host page that sets window.APP_ID and loads the CSS and entry scripts listed in
// www/app-config.json; the files themselves come from www/. Nothing goes to the network.
// A localhost origin: zmp-sdk treats localhost as its web simulator (`isMpWeb`) and h5.zdn.vn/zapps as Zalo
// (`isMp`). On any other origin, importing zmp-sdk leaves an unhandled rejection from getAppInfo, but a Mini
// App never runs there. Requests are fulfilled by page.route, so nothing needs to listen on this port.
export const ORIGIN = 'http://localhost:5499';
export const APP_ID = 'test-app';
const BASE = `/zapps/${APP_ID}/`;
const WWW = fileURLToPath(new URL('../www/', import.meta.url));
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };

export function hostPage() {
  const config = JSON.parse(readFileSync(join(WWW, 'app-config.json'), 'utf8'));
  const css = config.listCSS.map((href) => `<link rel="stylesheet" href="${BASE}${href}">`).join('');
  const preload = config.listAsyncJS.map((href) => `<link rel="modulepreload" href="${BASE}${href}">`).join('');
  const js = config.listSyncJS.map((src) => `<script type="module" src="${BASE}${src}"></script>`).join('');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${config.app.title}</title><script>window.APP_ID = ${JSON.stringify(APP_ID)};</script>${css}${preload}</head><body><div id="app"></div>${js}</body></html>`;
}

/** Routes every request to ORIGIN through the emulated host; anything else is aborted and recorded. */
export async function serveMiniApp(page, offOrigin) {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) {
      offOrigin.push(url.href);
      return route.abort();
    }
    if (!url.pathname.startsWith(BASE)) return route.fulfill({ status: 404, body: 'not found' });
    const rest = url.pathname.slice(BASE.length);
    if (rest.startsWith('assets/')) {
      const file = normalize(join(WWW, rest));
      if (!file.startsWith(WWW)) return route.fulfill({ status: 403, body: 'forbidden' });
      try {
        return route.fulfill({ status: 200, body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' });
      } catch {
        return route.fulfill({ status: 404, body: 'not found' });
      }
    }
    return route.fulfill({ status: 200, body: hostPage(), contentType: 'text/html; charset=utf-8' });
  });
}
