// Test-only accessibility check: axe-core's WCAG 2.1 A/AA rules on rendered markup. color-contrast is off
// because jsdom does not paint; contrast is checked on the tokens (packages/styles) and in the browser (e2e/).
import axe from 'axe-core';

const OPTIONS = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
  rules: { 'color-contrast': { enabled: false } },
};

/** @returns {Promise<string[]>} one line per violation and node; empty when clean */
export async function axeViolations(container) {
  const { violations } = await axe.run(container, OPTIONS);
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} (${v.help})`));
}
