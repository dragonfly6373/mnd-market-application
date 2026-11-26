import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';

const SRC = dirname(fileURLToPath(import.meta.url));
// Every deprecation active in this Sass version is an error, and any warning fails the test.
const FATAL = Object.values(sass.deprecations).filter((d) => d.status === 'active');

function compile(source) {
  const warnings = [];
  const options = {
    loadPaths: [SRC],
    fatalDeprecations: FATAL,
    logger: { warn: (message) => warnings.push(message), debug: (message) => warnings.push(message) },
  };
  const result = source === undefined ? sass.compile(join(SRC, 'index.scss'), options) : sass.compileString(source, options);
  return { css: result.css, warnings };
}

const usedIcons = () => {
  const block = readFileSync(join(SRC, 'icons.scss'), 'utf8').match(/\$used: \(([\s\S]*?)\n\);/)[1];
  return [...block.matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]);
};

const mdiMap = () =>
  new Map([...readFileSync(join(SRC, 'vendor/mdi-icons.scss'), 'utf8').matchAll(/"([a-z0-9-]+)": (F[0-9A-F]+)/g)].map((m) => [m[1], m[2]]));

describe('@mnd-market/styles', () => {
  it('compiles with no errors, warnings, or deprecations', () => {
    const { css, warnings } = compile();
    expect(warnings).toEqual([]);
    expect(css).toContain('--color-primary: #ff5722');
  });

  it('uses only Sass modules: no @import anywhere', () => {
    for (const file of readdirSync(SRC, { recursive: true }).filter((f) => f.endsWith('.scss'))) {
      expect(readFileSync(join(SRC, file), 'utf8'), file).not.toMatch(/^\s*@import\b/m);
    }
  });

  it('loads nothing from another origin', () => {
    const { css } = compile();
    expect(css).not.toMatch(/https?:\/\//);
    expect(css).not.toMatch(/url\(\s*["']?\/\//);
    expect(css).toContain('url("fonts/mdi/materialdesignicons-webfont.woff2")');
    expect(readFileSync(join(SRC, 'fonts/mdi/materialdesignicons-webfont.woff2')).subarray(0, 4).toString()).toBe('wOF2');
  });

  it('emits one class per used icon with its MDI codepoint, and no others', () => {
    const { css } = compile();
    const map = mdiMap();
    const used = usedIcons();
    expect(new Set(used).size).toBe(used.length);
    for (const name of used) {
      expect(css).toContain(`.mdi-${name}::before {\n  content: "\\${map.get(name)}";`);
    }
    const emitted = [...css.matchAll(/\.mdi-([a-z0-9-]+)::before/g)].map((m) => m[1]).filter((n) => n !== 'spin');
    expect(emitted.sort()).toEqual([...used].sort());
  });

  it('fails the build for an unknown icon name', () => {
    expect(() => compile('@use "icons"; .x { content: icons.codepoint("no-such-icon"); }')).toThrow(
      /Unknown Material Design Icon "no-such-icon"/,
    );
  });

  it('emits the tokens once even when several modules use them', () => {
    const { css } = compile();
    expect(css.match(/:root\s*{/g)).toHaveLength(1);
  });

  it('offers breakpoint mixins that emit nothing until included', () => {
    expect(compile('@use "mixins";').css).toBe('');
    expect(compile('@use "breakpoints";').css).toBe('');
    const { css, warnings } = compile('@use "mixins" as mx; .a { @include mx.from(tablet) { color: red; } @include mx.below(mobile) { color: blue; } }');
    expect(warnings).toEqual([]);
    expect(css).toContain('@media (min-width: 768px)');
    expect(css).toContain('@media (max-width: 479.98px)');
    expect(() => compile('@use "mixins" as mx; .a { @include mx.from(watch) { color: red; } }')).toThrow(/Unknown breakpoint "watch"/);
  });

  it('resolves through the package exports the way an app imports it', () => {
    const importers = [new sass.NodePackageImporter(join(SRC, '../../..'))];
    const options = { importers, fatalDeprecations: FATAL };
    const entry = sass.compileString('@use "pkg:@mnd-market/styles";', options).css;
    expect(entry.match(/:root\s*{/g)).toHaveLength(1);
    expect(sass.compileString('@use "pkg:@mnd-market/styles/critical";', options).css).toContain(':root');
    const component = sass.compileString(
      '@use "pkg:@mnd-market/styles/mixins" as mx; @use "pkg:@mnd-market/styles/breakpoints" as bp;' +
        '.c { @include mx.from(desktop) { max-width: bp.$breakpoint-tablet; } }',
      options,
    ).css;
    expect(component).not.toContain(':root');
    expect(component).toContain('@media (min-width: 1024px)');
  });

  it('keeps text colours at WCAG AA contrast (4.5:1) on the page and surface backgrounds', () => {
    const tokens = new Map([...compile().css.matchAll(/--(color-[a-z-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
    const luminance = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => {
      const [hi, lo] = [luminance(tokens.get(a)), luminance(tokens.get(b))].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const pairs = [
      ...['color-text', 'color-text-muted', 'color-primary-strong', 'color-danger', 'color-success', 'color-warning', 'color-info']
        .flatMap((text) => ['color-bg', 'color-surface'].map((bg) => [text, bg])),
      ['color-on-primary', 'color-primary-strong'],
      ['color-on-primary', 'color-primary-strong-hover'],
      ['color-on-secondary', 'color-secondary'],
    ];
    const failing = pairs.filter(([text, bg]) => !(contrast(text, bg) >= 4.5)).map(([text, bg]) => `${text} on ${bg}: ${contrast(text, bg).toFixed(2)}`);
    expect(failing).toEqual([]);
    // Non-text brand colour (icons, borders) needs 3:1 on the surface.
    expect(contrast('color-primary', 'color-surface')).toBeGreaterThanOrEqual(3);
  });

  it('offers a first-paint subset: tokens, base, and the icon box, with no font or glyphs (ADR-010 D2)', () => {
    const { css, warnings } = compile('@use "critical";');
    expect(warnings).toEqual([]);
    expect(css.match(/:root\s*{/g)).toHaveLength(1);
    expect(css).toMatch(/:focus-visible\s*{/);
    expect(css).toMatch(/\.mdi {[^}]*width: 1em;[^}]*height: 1em;/);
    expect(css).not.toContain('@font-face');
    expect(css).not.toMatch(/\.mdi-[a-z]/);
    // The full entry has the same icon box, once.
    expect(compile().css.match(/\.mdi {/g)).toHaveLength(1);
  });

  it('keeps the focus ring and honours reduced motion', () => {
    const { css } = compile();
    expect(css).toMatch(/:focus-visible\s*{\s*outline: var\(--focus-ring-width\) solid var\(--color-focus\)/);
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
