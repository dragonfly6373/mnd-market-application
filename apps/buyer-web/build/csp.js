// The Content-Security-Policy as nginx serves it (ADR-022). The policy lives once, in
// nginx/content-security-policy.inc.template; this module renders that file the way the image's envsubst does,
// so `vite preview` can send the same header in the browser checks and a unit test can read its directives.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inlineStyleHashes } from '../scripts/csp-style-hash.js';

const TEMPLATE = fileURLToPath(new URL('../nginx/content-security-policy.inc.template', import.meta.url));
const HEADER = /^add_header Content-Security-Policy "([^"]*)" always;$/m;

/**
 * The policy string of the template with `${CSP_*}` filled in, as envsubst does (an unset variable is empty).
 * @param {Record<string, string>} values CSP_STYLE_SOURCES, CSP_IMG_ORIGINS, CSP_CONNECT_ORIGINS
 */
export function renderPolicy(values, template = readFileSync(TEMPLATE, 'utf8')) {
  const match = HEADER.exec(template);
  if (!match) throw new Error('csp: no add_header Content-Security-Policy line in the template');
  return match[1].replace(/\$\{(\w+)\}/g, (_, name) => values[name] ?? '').replace(/\s+/g, ' ').replace(/\s+;/g, ';').trim();
}

/** The `style-src` sources for a built page: its inline styles' hashes, quoted as 06-csp-config.envsh does. */
export const styleSources = (html) => inlineStyleHashes(html).map((hash) => `'${hash}'`).join(' ');

/** The policy as a `{directive: [sources]}` map, for assertions. */
export function parsePolicy(policy) {
  return Object.fromEntries(policy.split(';').map((part) => part.trim().split(/\s+/)).filter(([name]) => name).map(([name, ...sources]) => [name, sources]));
}
