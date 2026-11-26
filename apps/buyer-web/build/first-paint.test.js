// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SHELL_CSS_BUDGET, compileShellCss, shellCssProblems, withShell } from './first-paint.js';

const PAGE = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <title>MND Market</title>
    <script type="module" crossorigin src="/assets/index-a1.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-b2.css">
  </head>
  <body><div id="root"></div></body>
</html>`;

describe('the first-paint shell CSS (ADR-010 D2, D4)', () => {
  const css = compileShellCss();

  it('passes its own checks: no literal colour outside :root, within the size budget', () => {
    expect(shellCssProblems(css)).toEqual([]);
    expect(Buffer.byteLength(css)).toBeLessThanOrEqual(SHELL_CSS_BUDGET);
  });

  it('holds the tokens once, the base, the icon box, and the app frame at both widths', () => {
    expect(css.match(/:root\{/g)).toHaveLength(1);
    expect(css).toContain('--color-surface: #ffffff');
    for (const selector of ['body{', '.mdi{', '.app-shell{', '.app-header{', '.app-header__inner{', '.app-brand{', '.app-nav__link{', '.app-main{', '.app-loading{']) {
      expect(css).toContain(selector);
    }
    expect(css).toMatch(/@media\(max-width: 767\.98px\)\{\.app-nav\{position:fixed/);
  });

  it('downloads nothing: no font, no glyph classes, no URL', () => {
    expect(css).not.toContain('@font-face');
    expect(css).not.toContain('url(');
    expect(css).not.toMatch(/\.mdi-[a-z]/);
  });

  it('flags a literal colour outside :root, in any notation, and an oversized result', () => {
    expect(shellCssProblems(':root{--a: #ffffff;--b: rgb(0 0 0 / 8%)}.x{color:var(--a)}')).toEqual([]);
    expect(shellCssProblems('.x{color:#fff}')).toEqual(['literal colour "#fff"']);
    expect(shellCssProblems('.x{box-shadow:0 1px 2px rgba(0,0,0,.1)}')).toEqual(['literal colour "rgba("']);
    expect(shellCssProblems('.x{border:1px solid white}')).toEqual(['literal colour "white"']);
    expect(shellCssProblems('.x{color:transparent}.white-space{white-space:nowrap}')).toEqual([]);
    expect(shellCssProblems(`.x{content:"${'a'.repeat(SHELL_CSS_BUDGET)}"}`)).toEqual([expect.stringMatching(/over the 8192-byte budget/)]);
  });
});

describe('the built page (ADR-010 D3)', () => {
  it('inlines the shell CSS before a non-blocking stylesheet link, with a <noscript> copy', () => {
    const html = withShell(PAGE, '.app-header{top:0}');
    expect(html).toContain('<style data-shell>.app-header{top:0}</style>\n    <link rel="stylesheet" crossorigin href="/assets/index-b2.css" media="print" data-app-styles>');
    expect(html).toContain('<noscript><link rel="stylesheet" crossorigin href="/assets/index-b2.css"></noscript>');
    expect(html.match(/<link rel="stylesheet"/g)).toHaveLength(2);
    expect(html.indexOf('<style')).toBeGreaterThan(html.indexOf('<meta charset'));
  });

  it('keeps <meta charset> within the first 1,024 bytes', () => {
    const html = withShell(PAGE, compileShellCss());
    expect(Buffer.byteLength(html.slice(0, html.indexOf('<meta charset')))).toBeLessThan(1024);
  });

  it('fails the build unless there is exactly one stylesheet link', () => {
    expect(() => withShell(PAGE.replace(/<link[^>]*>/, ''), '')).toThrow(/found 0/);
    const two = PAGE.replace('</head>', '<link rel="stylesheet" href="/assets/other.css">\n</head>');
    expect(() => withShell(two, '')).toThrow(/found 2/);
  });
});
