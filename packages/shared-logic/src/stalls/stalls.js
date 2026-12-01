// Stall detail (Storefront SAD §4 J3, §5.4, §8; ADR-001 D9; ADR-003 D6).
// - Profile: `GET /local-market/stalls/{stallId}` (Local Market SAD §8; built by backend E19-T04, approved
//   2026-11-26): `{ id, storeId, clusterId, name, locationLabel, fulfillmentModes, todayHours { opening,
//   closing }, operatingNow }`, served for a verified or suspended stall (a suspended one is never operating)
//   and `404` otherwise. `clusterId` is backend ADR-051 D5 (the answer to R8).
// - By store: `GET /local-market/stalls?storeId=` (same profile; `404` for a store that is not a stall; built by
//   E19-T04; backend ADR-048 D9), to name the stall of a buyer's order (E02-T10).
// - Products: the cluster listings filtered by `stallId` (listings/listings.js; backend ADR-051, built).
// - `dineIn {available, seats}` and `deliveryNote` follow backend ADR-062 D3 (the answer to R14; built by
//   E19-T14, approved 2026-11-27): information only, shown on the stall page (ADR-008 D2, E02-T17).
// - `todayHours {opening, closing}` is `"HH:mm:ss"` market time, a fraction only if one was stored, never
//   null in phase 1 (backend ADR-067 D1, the answer to R18); it is kept as `HH:mm`, its first five characters.
// - `photos` follows backend ADR-063 D10 and ADR-064 D1–D6 (the answers to R15 and R17; built by E19-T15 and
//   E19-T16, approved 2026-11-27): approved photos only, in the stall's order, each with its 800 rendition and
//   `sizes` (800 and 1600). URLs are `<store.media.public-base-url>/local-market/stall-photos/{photoId}/{size}`,
//   served without a key (E02-T18, compared with the built route in E02-T30).
//
// - `contact` follows backend ADR-048 D10 (the answer to R5): `{channel: "zalo", zaloUserId, url: null}` after the
//   stall opts in, and no key otherwise. Built by backend E19-T11 (`PublicStallContact`; staff set it with
//   `PATCH /stores/{storeId}/local-market/stall` `zaloContact: {enabled}`); the stall mock sends it for one stall.
// Personal data: `contact.zaloUserId` is the seller's app-scoped Zalo user ID. It is kept in the query cache
// only, and never logged, stored, put in a URL or a query key, or shown (ADR-003 D6); the Mini App passes it to
// `openChat` only. `contact.url` is never read (reserved, always null). A merchant phone is never read, whatever
// the response holds (ADR-001 D9).
import { useQuery } from '@tanstack/react-query';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { Fulfillment, useListings } from '../listings/listings.js';
import { useCluster } from '../clusters/clusters.js';
import { useClusterStore } from '../stores/cluster-store.js';

export const stallKeys = createQueryKeys('stall');

// `HH:mm`, optionally `:ss` and a fraction (backend ADR-067 D1); the first five characters are the time shown.
const MARKET_TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?$/;
const toHhMm = (value) => (typeof value === 'string' && MARKET_TIME.test(value) ? value.slice(0, 5) : null);

// An app-scoped Zalo user ID: letters, digits, `_`, `-` or `.`, at most 64 characters (Zalo reference §1, §4; the
// built backend stores it under the same pattern, V072 `CK_stall_zalo_contact_user_id`, E19-T11).
const ZALO_USER_ID = /^[A-Za-z0-9_.-]{1,64}$/;

/** `{ channel: 'zalo', zaloUserId }`, or null for no contact, another channel, or an ID that is not one (ADR-003 D6). */
function toContact(raw) {
  if (raw?.channel !== 'zalo' || typeof raw.zaloUserId !== 'string') return null;
  const zaloUserId = raw.zaloUserId.trim();
  return ZALO_USER_ID.test(zaloUserId) ? { channel: 'zalo', zaloUserId } : null;
}

/** `{ opening, closing }` as `HH:mm`, or null unless both are market times. */
function toTodayHours(raw) {
  const opening = toHhMm(raw?.opening);
  const closing = toHhMm(raw?.closing);
  return opening && closing ? { opening, closing } : null;
}
const text = (value) => (typeof value === 'string' ? value.trim() : '');
// Backend ADR-062 D2 (built, E19-T14): seats 1–200; the note trimmed, at most 160 characters, no control characters.
const MAX_SEATS = 200;
const MAX_NOTE_LENGTH = 160;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/;

// Backend ADR-063 D5: at most 6 photos, captions at most 80 characters with no control characters.
const MAX_PHOTOS = 6;
const MAX_CAPTION_LENGTH = 80;
const validText = (value, max) => [...value].length <= max && !CONTROL_CHARACTERS.test(value);
const isDimension = (value) => Number.isInteger(value) && value > 0;

/** An absolute `https` URL, or `http` on localhost for development (backend ADR-064 D6); else null. */
function photoUrl(value) {
  try {
    const url = new URL(text(value));
    const local = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
    return url.protocol === 'https:' || local ? url.href : null;
  } catch {
    return null;
  }
}

/** One rendition `{ width, height, url }`, or null. */
function toRendition(raw) {
  const url = photoUrl(raw?.url);
  return url && isDimension(raw.width) && isDimension(raw.height) ? { width: raw.width, height: raw.height, url } : null;
}

/**
 * Approved photos → `[{ id, caption, url, width, height, sizes }]`, at most 6, in order. A photo without
 * an id, a usable 800 rendition, or with a caption outside the contract is left out; `sizes` always holds
 * at least the 800 rendition, smallest first.
 */
function toPhotos(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const photos = [];
  for (const item of raw) {
    const id = text(item?.id);
    const main = toRendition(item);
    const caption = text(item?.caption);
    if (!id || seen.has(id) || !main || (caption && !validText(caption, MAX_CAPTION_LENGTH))) continue;
    const sizes = (Array.isArray(item.sizes) ? item.sizes : []).map(toRendition).filter(Boolean);
    if (!sizes.some((size) => size.url === main.url)) sizes.push(main);
    seen.add(id);
    photos.push({ id, caption: caption || null, ...main, sizes: sizes.sort((a, b) => a.width - b.width) });
    if (photos.length === MAX_PHOTOS) break;
  }
  return photos;
}

/** `{ seats }` (an integer 1–200, or null when unknown) for a stall with seating, else null. */
function toDineIn(raw) {
  if (raw?.available !== true) return null;
  const { seats } = raw;
  return { seats: Number.isInteger(seats) && seats >= 1 && seats <= MAX_SEATS ? seats : null };
}

/** The stall's delivery note, only while it offers self-delivery; anything outside ADR-062 D2 is dropped. */
function toDeliveryNote(raw, fulfillmentModes) {
  const note = text(raw);
  if (!note || !fulfillmentModes.includes(Fulfillment.SELF_DELIVERY)) return null;
  return validText(note, MAX_NOTE_LENGTH) ? note : null;
}

/** The client route of a stall (Storefront SAD §4). */
export const stallPath = (stallId) => `/stalls/${encodeURIComponent(stallId)}`;

/**
 * One backend stall → `{ id, storeId, clusterId, name, locationLabel, fulfillmentModes, todayHours,
 * operatingNow, dineIn, deliveryNote, photos, contact }`, or null when it cannot be shown. Only these fields are kept.
 */
export function toStallProfile(raw) {
  if (raw === null || typeof raw !== 'object' || !text(raw.id) || !text(raw.name)) return null;
  const fulfillmentModes = Array.isArray(raw.fulfillmentModes) ? raw.fulfillmentModes.filter((m) => m === Fulfillment.SELF_DELIVERY || m === Fulfillment.PICKUP) : [];
  return {
    id: text(raw.id),
    storeId: text(raw.storeId) || null,
    clusterId: text(raw.clusterId) || null,
    name: text(raw.name),
    // The public location label (block and unit, composed by the backend), shown because buyers collect
    // there (Local Market SAD §10).
    locationLabel: text(raw.locationLabel),
    fulfillmentModes,
    todayHours: toTodayHours(raw.todayHours),
    operatingNow: raw.operatingNow === true,
    dineIn: toDineIn(raw.dineIn),
    deliveryNote: toDeliveryNote(raw.deliveryNote, fulfillmentModes),
    photos: toPhotos(raw.photos),
    contact: toContact(raw.contact),
  };
}

/**
 * The text the Mini App pre-fills in the Zalo chat with a stall: the order's display ID only, when there is one,
 * and never an address (ADR-003 D6; user decision 2026-12-01: "Đơn hàng #<displayId>", empty on the stall screen).
 */
export const zaloContactMessage = (displayId) => (typeof displayId === 'string' && displayId.trim() ? `Đơn hàng #${displayId.trim()}` : '');

export async function fetchStall(apiClient, stallId, { signal } = {}) {
  const { data } = await apiClient.get(`/local-market/stalls/${encodeURIComponent(stallId)}`, { signal });
  return toStallProfile(data);
}

/** The stall profile looked up by its store, cached apart from the profile by stall ID. */
export const stallByStoreKey = (storeId) => [...stallKeys.all, 'by-store', storeId];

export async function fetchStallByStore(apiClient, storeId, { signal } = {}) {
  const { data } = await apiClient.get('/local-market/stalls', { query: { storeId }, signal });
  return toStallProfile(data);
}

/** The public stall profile; a `404` is final (the query client does not retry a 4xx). */
export function useStall(stallId) {
  const apiClient = useApiClient();
  return useQuery({
    queryKey: stallKeys.detail(stallId),
    queryFn: ({ signal }) => fetchStall(apiClient, stallId, { signal }),
    enabled: Boolean(stallId),
  });
}

/**
 * The whole stall screen for both apps: the profile, then its products (all categories and fulfillment
 * modes, paged like the home listings). The products wait for the profile, which names the cluster; the
 * selected cluster is the fallback for a profile without `clusterId`.
 * `clusterName` names the stall's own cluster for "Giao trong <cluster>" (ADR-008 D1): the selected
 * cluster's name when it is the same cluster (no request), otherwise the cluster read; null until known.
 * @param {{ stallId: string, fallbackClusterId?: string|null, now?: () => Date }} options `now` is for tests
 * @returns props for `StallHeader` and `ListingResults` from `@mnd-market/ui`
 */
export function useStallDetail({ stallId, fallbackClusterId = null, now }) {
  const stall = useStall(stallId);
  const clusterId = stall.data?.clusterId ?? fallbackClusterId;
  const selected = useClusterStore((state) => state.cluster);
  const ownClusterId = stall.data ? clusterId : null;
  const isSelected = Boolean(ownClusterId && selected?.id === ownClusterId);
  const ownCluster = useCluster(isSelected ? null : ownClusterId);
  const clusterName = isSelected ? selected.name : (ownCluster.data?.id === ownClusterId && ownCluster.data?.name) || null;
  const notFound = stall.error?.kind === ErrorKind.NOT_FOUND;
  const products = useListings({ clusterId, stallId, enabled: Boolean(stall.data), now });
  return {
    stall: {
      data: stall.data ?? null,
      isLoading: stall.isPending,
      // A response the client cannot read is shown as not found, like a 404.
      notFound: notFound || (stall.isSuccess && stall.data === null),
      error: notFound ? null : stall.error,
      onRetry: () => stall.refetch(),
      clusterName,
    },
    products: {
      listings: products.data?.pages.flatMap((page) => page.items),
      isLoading: Boolean(stall.data) && products.isPending && Boolean(clusterId),
      error: products.error,
      onRetry: () => products.refetch(),
      hasMore: Boolean(products.hasNextPage),
      isLoadingMore: products.isFetchingNextPage,
      onLoadMore: () => products.fetchNextPage(),
      filtered: false,
    },
  };
}
