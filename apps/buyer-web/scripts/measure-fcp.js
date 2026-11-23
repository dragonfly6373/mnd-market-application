// First Contentful Paint of the production build (ADR-001 D14: under 1.0 s on a mid-range phone over 4G;
// SAD §13 records it at each phase gate). An approximation of a Lighthouse mobile run, not Lighthouse itself:
// - dist/ is served from localhost with gzip, like static hosting (vite preview does not compress);
// - Chromium gets Lighthouse's DevTools-applied mobile throttling: 562.5 ms RTT, 1474.56 kbps down,
//   675 kbps up, CPU 4x slower, and a Moto G Power viewport (412 x 823 @ 1.75x);
// - every run is a cold load in a new context; the median of RUNS is reported.
// Usage: yarn workspace @mnd-market/buyer-web build && yarn workspace @mnd-market/buyer-web measure:fcp
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const RUNS = Number(process.env.FCP_RUNS ?? 5);
const BUDGET_MS = 1000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/ is missing: run the build first.');
  process.exit(2);
}

const server = createServer((req, res) => {
  const path = normalize(join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  const file = path.startsWith(DIST) && existsSync(path) && statSync(path).isFile() ? path : join(DIST, 'index.html');
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  let body = readFileSync(file);
  const headers = { 'Content-Type': type, 'Cache-Control': 'no-store' };
  if (!type.startsWith('font/') && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
    body = gzipSync(body, { level: 9 });
    headers['Content-Encoding'] = 'gzip';
  }
  res.writeHead(200, headers).end(body);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const results = [];
try {
  for (let run = 0; run < RUNS; run += 1) {
    const context = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 562.5,
      downloadThroughput: (1474.56 * 1024) / 8,
      uploadThroughput: (675 * 1024) / 8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(url, { waitUntil: 'load' });
    const fcp = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const done = (entries) => {
            const entry = entries.find((e) => e.name === 'first-contentful-paint');
            if (entry) resolve(entry.startTime);
          };
          done(performance.getEntriesByType('paint'));
          new PerformanceObserver((list) => done(list.getEntries())).observe({ type: 'paint', buffered: true });
        }),
    );
    results.push(Math.round(fcp));
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

const sorted = [...results].sort((a, b) => a - b);
const median = sorted[Math.floor(sorted.length / 2)];
console.log(`FCP runs (ms): ${results.join(', ')}`);
console.log(`FCP median: ${median} ms (budget ${BUDGET_MS} ms): ${median < BUDGET_MS ? 'within budget' : 'OVER BUDGET'}`);
