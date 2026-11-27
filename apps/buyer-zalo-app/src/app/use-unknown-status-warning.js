// The development-only warning for an unknown `buyerStatus` (ADR-003 D5), as in buyer-web (E02-T10). It stays in
// each app because shared-logic does not read `import.meta.env`.
import { isKnownBuyerStatus } from '@mnd-market/shared-logic';
import { useEffect } from 'react';

const warned = new Set();

/**
 * In development only, warns once per `buyerStatus` value outside the closed list (ADR-003 D5), naming the
 * value and nothing else about the order. The screen shows it as "Đang xử lý" either way.
 */
export function useUnknownStatusWarning(statuses) {
  const unknown = [...new Set(statuses.filter((status) => !isKnownBuyerStatus(status)))].sort().join('\n');
  useEffect(() => {
    if (!import.meta.env.DEV || !unknown) return;
    for (const status of unknown.split('\n')) {
      if (warned.has(status)) continue;
      warned.add(status);
      console.warn(`Unknown buyerStatus: ${JSON.stringify(status)}`);
    }
  }, [unknown]);
}
