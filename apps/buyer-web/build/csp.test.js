// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inlineStyleHashes } from '../scripts/csp-style-hash.js';
import { parsePolicy, renderPolicy, styleSources } from './csp.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const HTML = '<head><style data-shell>.a{color:red}</style><link rel="stylesheet" href="/x.css"></head>';
const VALUES = { CSP_STYLE_SOURCES: styleSources(HTML), CSP_IMG_ORIGINS: 'https://media.example.vn', CSP_CONNECT_ORIGINS: 'https://id.example.vn' };

describe('the policy template (ADR-022 D1)', () => {
  const policy = parsePolicy(renderPolicy(VALUES));

  it('allows only self by default and never unsafe-inline or unsafe-eval', () => {
    expect(policy['default-src']).toEqual(["'self'"]);
    expect(policy['script-src']).toEqual(["'self'"]);
    expect(JSON.stringify(policy)).not.toMatch(/unsafe-|\*/);
  });

  it('takes images, connections and the inline shell style from configuration', () => {
    expect(policy['img-src']).toEqual(["'self'", 'https://media.example.vn']);
    expect(policy['connect-src']).toEqual(["'self'", 'https://id.example.vn']);
    expect(policy['style-src']).toEqual(["'self'", `'${inlineStyleHashes(HTML)[0]}'`]);
  });

  it('forbids framing, base rewrites, plugins and foreign form posts', () => {
    expect(policy['frame-ancestors']).toEqual(["'none'"]);
    expect(policy['base-uri']).toEqual(["'self'"]);
    expect(policy['form-action']).toEqual(["'self'"]);
    expect(policy['object-src']).toEqual(["'none'"]);
  });

  it('hard-codes no host: an origin appears only through a variable', () => {
    expect(read('../nginx/content-security-policy.inc.template').replace(/^#.*$/gm, '')).not.toMatch(/https?:\/\//);
  });

  it('with no configured origins allows only self', () => {
    const bare = parsePolicy(renderPolicy({ CSP_STYLE_SOURCES: VALUES.CSP_STYLE_SOURCES }));
    expect(bare['img-src']).toEqual(["'self'"]);
    expect(bare['connect-src']).toEqual(["'self'"]);
  });
});

describe('inlineStyleHashes', () => {
  it('hashes each inline style body in base64 and ignores links', () => {
    expect(inlineStyleHashes(HTML)).toEqual(['sha256-AYkV/wUaXEz1i9pndN1veIXFHZVFTj4Ojce2rMK7bSc=']);
    expect(inlineStyleHashes('<p>none</p>')).toEqual([]);
  });
});

describe('nginx wiring', () => {
  const site = read('../nginx/default.conf.template');
  const locations = site.split(/\n {2}location /).slice(1).filter((l) => l.includes('security-headers.conf'));

  it('includes the transport headers and the policy in every location that serves the site', () => {
    expect(locations).toHaveLength(2);
    for (const location of locations) expect(location).toContain('include /etc/nginx/conf.d/content-security-policy.inc;');
  });

  it('sends HSTS only for a TLS request, and the other transport headers always', () => {
    expect(site).toMatch(/map \$forwarded_proto \$hsts \{\s*default "";\s*https "max-age=31536000; includeSubDomains; preload";/);
    const headers = read('../nginx/security-headers.conf');
    expect(headers).toContain('add_header Strict-Transport-Security $hsts always;');
    for (const name of ['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy']) expect(headers).toMatch(new RegExp(`add_header ${name} "[^"]+" always;`));
  });

  it('renders CSP_* variables in the image and ships the style hashes', () => {
    const image = read('../Dockerfile');
    expect(image).toContain('NGINX_ENVSUBST_FILTER="^(API|CSP)_"');
    expect(image).toContain('/csp-style-hashes');
    expect(image).toContain('06-csp-config.envsh');
  });
});

describe('06-csp-config.envsh', () => {
  const script = new URL('../nginx/06-csp-config.envsh', import.meta.url).pathname;
  const dir = mkdtempSync(join(tmpdir(), 'csp-'));
  const hashes = join(dir, 'hashes');
  writeFileSync(hashes, 'sha256-abc+/=\n');
  const run = (env) => spawnSync('sh', ['-c', `. "${script}" && printf '%s|%s|%s' "$CSP_STYLE_SOURCES" "$CSP_IMG_ORIGINS" "$CSP_CONNECT_ORIGINS"`], { env: { PATH: process.env.PATH, CSP_STYLE_HASHES_FILE: hashes, ...env }, encoding: 'utf8' });

  it('exports the quoted hashes and the checked origins', () => {
    const result = run({ CSP_IMG_ORIGINS: 'https://media.example.vn https://cdn.example.vn:8443', CSP_CONNECT_ORIGINS: 'http://localhost:8080' });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(" 'sha256-abc+/='|https://media.example.vn https://cdn.example.vn:8443|http://localhost:8080");
  });

  it('warns but starts when no media origin is set', () => {
    const result = run({});
    expect(result.status).toBe(0);
    expect(result.stderr).toContain('CSP_IMG_ORIGINS is empty');
  });

  it.each([
    ['a path', 'https://media.example.vn/photos'],
    ['plain http', 'http://media.example.vn'],
    ['a wildcard', 'https://*.example.vn'],
    ['a quote', "https://a.example.vn'"],
    ['a semicolon', 'https://a.example.vn;'],
    ['a bare scheme', 'https://'],
    ['a bare word', 'media.example.vn'],
  ])('refuses %s', (_, origin) => {
    const result = run({ CSP_IMG_ORIGINS: origin });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('CSP_IMG_ORIGINS');
  });

  it('refuses to start without a style hash', () => {
    const result = run({ CSP_STYLE_HASHES_FILE: join(dir, 'missing') });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('no style hash');
  });
});
