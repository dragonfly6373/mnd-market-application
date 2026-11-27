// MDI webfont icon from @mnd-market/styles (ADR-001 D12). Decorative: always aria-hidden, so the
// control or text next to it must carry the accessible name. The name must be in the styles $used list.
export function Icon({ name, className }) {
  return <span className={['mdi', `mdi-${name}`, className].filter(Boolean).join(' ')} aria-hidden="true" />;
}

/**
 * A rotating ring drawn in CSS, 1em square, in the current text colour. Unlike the `loading` glyph it has
 * no text, so the icon font arriving while it shows moves nothing (ADR-010 D4, E02-T21). Decorative.
 */
export function Spinner({ className }) {
  return <span className={['spinner', className].filter(Boolean).join(' ')} aria-hidden="true" />;
}
