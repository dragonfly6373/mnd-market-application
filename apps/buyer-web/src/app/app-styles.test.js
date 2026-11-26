import { afterEach, describe, expect, it } from 'vitest';
import { applyAppStyles } from './app-styles.js';

const settled = (promise) => Promise.race([promise.then(() => true), new Promise((resolve) => setTimeout(() => resolve(false), 20))]);

function addLink({ loaded = false } = {}) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.media = 'print';
  link.dataset.appStyles = '';
  if (loaded) Object.defineProperty(link, 'sheet', { value: {} });
  document.head.append(link);
  return link;
}

describe('applyAppStyles (ADR-010 D3)', () => {
  afterEach(() => document.head.replaceChildren());

  it('resolves at once when there is no deferred stylesheet (dev)', async () => {
    expect(await settled(applyAppStyles())).toBe(true);
  });

  it('switches the stylesheet to all media and resolves at once when it has loaded', async () => {
    const link = addLink({ loaded: true });
    expect(await settled(applyAppStyles())).toBe(true);
    expect(link.media).toBe('all');
  });

  it('waits for a stylesheet that is still loading', async () => {
    const link = addLink();
    const applied = applyAppStyles();
    expect(link.media).toBe('all');
    expect(await settled(applied)).toBe(false);
    link.dispatchEvent(new Event('load'));
    expect(await settled(applied)).toBe(true);
  });

  it('does not hold the app back when the stylesheet fails', async () => {
    const link = addLink();
    const applied = applyAppStyles();
    link.dispatchEvent(new Event('error'));
    expect(await settled(applied)).toBe(true);
  });
});
