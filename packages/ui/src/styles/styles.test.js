import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';

// Compiles the component styles the way an app's style entry does (ADR-002 D4): bare `@mnd-market/<pkg>/<sub>`
// URLs resolve through that package's `exports` with the `sass` condition, as Vite resolves them.
const PACKAGES = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const workspaceImporter = {
  findFileUrl(url) {
    const match = /^@mnd-market\/([a-z-]+)(\/.*)?$/.exec(url);
    if (!match) return null;
    const dir = join(PACKAGES, match[1]);
    const entry = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).exports?.[`.${match[2] ?? ''}`];
    return entry?.sass ? pathToFileURL(join(dir, entry.sass)) : null;
  },
};
const FATAL = Object.values(sass.deprecations).filter((d) => d.status === 'active');

function compile(source) {
  const warnings = [];
  const css = sass.compileString(source, {
    importers: [workspaceImporter],
    fatalDeprecations: FATAL,
    logger: { warn: (m) => warnings.push(m), debug: (m) => warnings.push(m) },
  }).css;
  return { css, warnings };
}

describe('@mnd-market/ui/styles', () => {
  it('compiles cleanly after @mnd-market/styles, as an app entry uses it', () => {
    const { css, warnings } = compile('@use "@mnd-market/styles"; @use "@mnd-market/ui/styles" as ui-styles;');
    expect(warnings).toEqual([]);
    expect(css.match(/:root\s*{/g)).toHaveLength(1);
    for (const selector of ['.button--primary', '.state__title', '.confirm-dialog::backdrop']) expect(css).toContain(selector);
  });

  it('emits no tokens of its own and uses tokens, not literal colours', () => {
    const { css } = compile('@use "@mnd-market/ui/styles";');
    expect(css).not.toContain(':root');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
  });
});
