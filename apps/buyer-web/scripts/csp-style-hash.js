// The Content-Security-Policy `style-src` hashes of a built page (ADR-022 D1). The build inlines one
// <style data-shell> (ADR-010 D2); CSP allows an inline style only by the hash of its exact text, so the image
// build runs this on dist/index.html and the entrypoint puts the result into the policy.
//   node scripts/csp-style-hash.js dist/index.html   → one `sha256-<base64>` per inline <style>, one per line
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const INLINE_STYLE = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;

/** `sha256-<base64>` of each inline <style> body in `html`, in document order, without duplicates. */
export function inlineStyleHashes(html) {
  const hashes = [...html.matchAll(INLINE_STYLE)].map(([, body]) => `sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}`);
  return [...new Set(hashes)];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [file] = process.argv.slice(2);
  if (!file) {
    console.error('usage: node scripts/csp-style-hash.js <index.html>');
    process.exit(2);
  }
  const hashes = inlineStyleHashes(readFileSync(file, 'utf8'));
  if (!hashes.length) {
    console.error(`csp-style-hash: no inline <style> in ${file}`);
    process.exit(1);
  }
  console.log(hashes.join('\n'));
}
