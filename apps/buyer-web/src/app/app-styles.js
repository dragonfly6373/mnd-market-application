// The main stylesheet's hand-off (ADR-010 D3). The build marks it `media="print" data-app-styles`, so it does
// not block the first paint of the shell in index.html. Before React's first render it is switched to
// `media="all"`, and the render waits until it has loaded, so the page never shows without its styles. A
// stylesheet that fails to load does not stop the app. In dev there is no such link (Vite injects the styles).

/** Applies the main stylesheet; resolves once it is in use. */
export function applyAppStyles(doc = document) {
  const link = doc.querySelector('link[data-app-styles]');
  if (!link) return Promise.resolve();
  link.media = 'all';
  if (link.sheet) return Promise.resolve();
  return new Promise((resolve) => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
}
