// MDI webfont icon from @mnd-market/styles (ADR-001 D12). Decorative: always aria-hidden, so the
// control or text next to it must carry the accessible name. The name must be in the styles $used list.
export function Icon({ name, className }) {
  return <span className={['mdi', `mdi-${name}`, className].filter(Boolean).join(' ')} aria-hidden="true" />;
}
