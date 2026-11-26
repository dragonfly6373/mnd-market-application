// Home discovery state (Storefront SAD §4 J2, E02-T02), shared by both apps. The filters live in the URL
// (`?q=&category=&fulfillment=`, English names per SAD §4), so the app passes its router's search params
// in; shared-logic itself never imports the router (SAD §2).
//   q            committed search text
//   category     a category id, `all`, or absent (absent = the time slot's default, ADR-001 D11)
//   fulfillment  `delivery`, `pickup`, or absent (all)
import { useEffect, useState } from 'react';
import { getTimeSlot } from '../utils/time-slot.js';
import { Fulfillment, useCategories, useListings } from './listings.js';
import { defaultCategoryFor } from './slot-categories.js';

export const ALL_CATEGORIES = 'all';
const FULFILLMENT_BY_PARAM = Object.freeze({ delivery: Fulfillment.SELF_DELIVERY, pickup: Fulfillment.PICKUP });
const PARAM_BY_FULFILLMENT = Object.freeze({ [Fulfillment.SELF_DELIVERY]: 'delivery', [Fulfillment.PICKUP]: 'pickup' });

/** @returns {{ q: string, category: string|null, fulfillment: string }} `category` null = slot default */
export function readDiscoveryParams(searchParams) {
  return {
    q: (searchParams.get('q') ?? '').trim(),
    category: searchParams.get('category')?.trim() || null,
    fulfillment: FULFILLMENT_BY_PARAM[searchParams.get('fulfillment')] ?? Fulfillment.ALL,
  };
}

/** A copy of `searchParams` with the changes applied; empty values are removed. Other params are kept. */
export function writeDiscoveryParams(searchParams, changes) {
  const next = new URLSearchParams(searchParams);
  const set = (name, value) => (value ? next.set(name, value) : next.delete(name));
  if ('q' in changes) set('q', changes.q.trim());
  if ('category' in changes) set('category', changes.category);
  if ('fulfillment' in changes) set('fulfillment', PARAM_BY_FULFILLMENT[changes.fulfillment] ?? null);
  return next;
}

/**
 * @param {object} options
 * @param {{ id: string, salesChannelId: string } | null} options.cluster the selected cluster
 * @param {URLSearchParams} options.searchParams from the router
 * @param {(update: (prev: URLSearchParams) => URLSearchParams, options: { replace: boolean }) => void}
 *   options.setSearchParams from the router (react-router's signature)
 * @param {() => Date} [options.now] for tests
 * @param {number} [options.searchDelayMs] typing pause before the search is committed
 */
export function useHomeDiscovery({ cluster, searchParams, setSearchParams, now = () => new Date(), searchDelayMs = 400 }) {
  const [slot] = useState(() => getTimeSlot(now()));
  const params = readDiscoveryParams(searchParams);
  const categories = useCategories(cluster?.salesChannelId);

  // Without an explicit choice the slot picks the chip, so wait for the categories rather than asking for
  // "all" first and then again (no duplicate request). A failed category load falls back to all.
  const waitingForDefault = params.category === null && categories.isPending;
  const categoryId = params.category === ALL_CATEGORIES ? null : (params.category ?? defaultCategoryFor(slot.code, categories.data));
  const filters = { q: params.q, categoryId, fulfillment: params.fulfillment };
  const listings = useListings({ clusterId: cluster?.id ?? null, filters, enabled: !waitingForDefault, now });

  // The search box text: follows the URL when it changes elsewhere (clear, back), and is committed after
  // a pause or on Enter.
  const [draft, setDraft] = useState({ text: params.q, base: params.q });
  let text = draft.text;
  if (draft.base !== params.q) {
    text = params.q;
    setDraft({ text, base: params.q });
  }

  const update = (changes) => setSearchParams((prev) => writeDiscoveryParams(prev, changes), { replace: true });

  useEffect(() => {
    if (text.trim() === params.q) return undefined;
    const timer = setTimeout(() => setSearchParams((prev) => writeDiscoveryParams(prev, { q: text }), { replace: true }), searchDelayMs);
    return () => clearTimeout(timer);
  }, [text, params.q, searchDelayMs, setSearchParams]);

  const items = listings.data?.pages.flatMap((page) => page.items);
  const filtered = Boolean(params.q || categoryId || params.fulfillment !== Fulfillment.ALL);

  return {
    slot,
    search: {
      value: text,
      onChange: (value) => setDraft({ text: value, base: params.q }),
      onSubmit: () => text.trim() !== params.q && update({ q: text }),
      onClear: () => {
        setDraft({ text: '', base: params.q });
        if (params.q) update({ q: '' });
      },
    },
    categories: {
      // The first load only (`isLoading`, not `isPending`: a query without a channel never loads). Home
      // keeps the row's space meanwhile (E02-T20).
      isLoading: categories.isLoading,
      items: categories.data ?? [],
      selectedId: categoryId,
      onSelect: (id) => update({ category: id ?? ALL_CATEGORIES }),
    },
    fulfillment: { value: params.fulfillment, onChange: (value) => update({ fulfillment: value }) },
    results: {
      listings: items,
      isLoading: waitingForDefault || listings.isPending,
      error: listings.error,
      onRetry: () => listings.refetch(),
      hasMore: Boolean(listings.hasNextPage),
      isLoadingMore: listings.isFetchingNextPage,
      onLoadMore: () => listings.fetchNextPage(),
      filtered,
      onClearFilters: () => {
        setDraft({ text: '', base: params.q });
        update({ q: '', category: ALL_CATEGORIES, fulfillment: Fulfillment.ALL });
      },
    },
  };
}
