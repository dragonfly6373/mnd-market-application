// The home screen's default category chip for each time slot (ADR-001 D11; SAD §5.3).
//
// PROVISIONAL (user decision 2026-11-23, E02-T02): the market's real categories are not defined yet, so
// each slot lists category handles in priority order. The first one that `GET /categories` returns for
// the cluster's channel becomes the default chip; if none does, the default is "all". Handles are catalog
// data (derived from Vietnamese names, Product SAD "Handles"), not names we choose; adjust this table once
// the platform defines the market categories.
import { TimeSlotCode } from '../utils/time-slot.js';

export const SLOT_CATEGORY_HANDLES = Object.freeze({
  [TimeSlotCode.MORNING]: Object.freeze(['an-sang', 'ca-phe', 'banh-mi', 'xoi']),
  [TimeSlotCode.LUNCH]: Object.freeze(['com', 'bun-pho', 'mi', 'com-van-phong']),
  [TimeSlotCode.AFTERNOON_EVENING]: Object.freeze(['an-vat', 'tra-sua', 'com', 'lau']),
  [TimeSlotCode.NIGHT]: Object.freeze(['an-dem', 'chao', 'mi', 'an-vat']),
});

/**
 * The default category for a slot: the id of the first handle in its list that `categories` contains,
 * or null for "all".
 * @param {string} slotCode a TimeSlotCode
 * @param {Array<{ id: string, handle: string }>} [categories]
 */
export function defaultCategoryFor(slotCode, categories = []) {
  for (const handle of SLOT_CATEGORY_HANDLES[slotCode] ?? []) {
    const match = categories.find((category) => category.handle === handle);
    if (match) return match.id;
  }
  return null;
}
