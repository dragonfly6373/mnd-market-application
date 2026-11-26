// First paint from index.html alone (ADR-010, ADR-001 D14). A Vite plugin that:
// - compiles src/styles/shell.scss (the tokens, base, and app frame) and inlines it as one <style> in <head>
//   (D2), so the hand-written shell in index.html (D1) paints before any external stylesheet;
// - in the build, marks Vite's stylesheet link `media="print" data-app-styles`, so it no longer blocks
//   rendering; src/app/app-styles.js applies it before the first render (D3). A <noscript> copy keeps a
//   normal link.
// The inline CSS is checked here, so a build fails rather than ship it: no literal colour outside the token
// definitions in :root, and at most SHELL_CSS_BUDGET bytes (D4).
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as sass from 'sass';

const SHELL_ENTRY = fileURLToPath(new URL('../src/styles/shell.scss', import.meta.url));
export const SHELL_CSS_BUDGET = 8 * 1024;

const require = createRequire(import.meta.url);

// `@use "@mnd-market/…"` resolves through the package's exports, as Vite does for the app's style entry.
const workspaceImporter = {
  findFileUrl(url) {
    return url.startsWith('@mnd-market/') ? pathToFileURL(require.resolve(url)) : null;
  },
};

/** The compiled, minified shell CSS. */
export function compileShellCss() {
  return sass.compile(SHELL_ENTRY, { style: 'compressed', importers: [workspaceImporter] }).css;
}

const LITERAL_COLOURS = [
  /#[0-9a-f]{3,8}\b/gi,
  /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/gi,
  /(?<![\w-])(?:white|black|red|green|blue|gr[ae]y|orange|yellow|purple|pink|brown|silver)(?![\w-])/gi,
];

/** Problems with the shell CSS: literal colours outside the `:root` token definitions, and the size budget. */
export function shellCssProblems(css) {
  const outsideTokens = css.replace(/:root\{[^}]*\}/g, '');
  const problems = LITERAL_COLOURS.flatMap((pattern) => [...outsideTokens.matchAll(pattern)].map((m) => `literal colour "${m[0]}"`));
  const size = Buffer.byteLength(css);
  if (size > SHELL_CSS_BUDGET) problems.push(`${size} bytes, over the ${SHELL_CSS_BUDGET}-byte budget`);
  return problems;
}

const STYLESHEET_LINK = /<link rel="stylesheet"([^>]*?) href="([^"]+\.css)"([^>]*)>/g;

const shellStyle = (css) => `<style data-shell>${css}</style>`;

/**
 * The built page: the shell <style> just before the stylesheet link, so the cascade order is unchanged and
 * <meta charset> stays in the first 1,024 bytes; the link made non-blocking with `media="print"
 * data-app-styles`, and a <noscript> copy. Exactly one link is expected (the app's style entry); anything
 * else fails the build.
 */
export function withShell(html, css) {
  const links = [...html.matchAll(STYLESHEET_LINK)];
  if (links.length !== 1) throw new Error(`first-paint: expected one stylesheet link in index.html, found ${links.length}`);
  return html.replace(STYLESHEET_LINK, (_, before, href, after) => {
    const attributes = `${before} href="${href}"${after}`;
    return [shellStyle(css), `<link rel="stylesheet"${attributes} media="print" data-app-styles>`, `<noscript><link rel="stylesheet"${attributes}></noscript>`].join('\n    ');
  });
}

/** @returns {import('vite').Plugin} */
export function firstPaint() {
  return {
    name: 'mnd-market:first-paint',
    transformIndexHtml: {
      // After Vite has added the built stylesheet and script tags.
      order: 'post',
      handler(html, { bundle }) {
        const css = compileShellCss();
        const problems = shellCssProblems(css);
        if (problems.length) throw new Error(`first-paint: the shell CSS fails ADR-010 D4: ${problems.join('; ')}`);
        // In dev there is no stylesheet link: Vite injects the styles from JavaScript, after the shell's.
        return bundle ? withShell(html, css) : html.replace('</head>', `  ${shellStyle(css)}\n  </head>`);
      },
    },
  };
}
