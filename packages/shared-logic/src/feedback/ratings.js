// Seller and product ratings (Storefront SAD §4 J9, ADR-015 D3, D4, D11). Built backend routes (Feedback SAD §11.6,
// backend E16-T04, E16-T07; the built code is the contract):
// - `GET /stores/{storeId}/rating-summary` (storefront key or a person): `{storeId, ratingCount, averageRating,
//   ratingCounts {"1".."5"}}`; all zero for a store with no rating. The `storeId` is the stall profile's.
// - `GET /products/{productId}/rating-summary`: the same with `productId` and `reviewCount`.
// - Seller rating of an order (a person only): `GET /orders/{orderId}/seller-rating` (`404` when none),
//   `POST /orders/{orderId}/seller-rating {overall, deliverySpeed?, packaging?}` (`201`), `PATCH
//   /seller-ratings/{id} {version, overall?, deliverySpeed?, packaging?}`, `DELETE /seller-ratings/{id}` (`204`);
//   the rating is `{id, storeId, orderId, overall, deliverySpeed, packaging, status, version, createdAt, updatedAt}`.
// The backend computes every aggregate; the client never does (ADR-015 §3). Scores are whole numbers 1 to 5.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { orderKeys } from '../orders/orders.js';
import { feedbackProblem } from './refusals.js';

export const feedbackKeys = createQueryKeys('feedback');
export const storeRatingKey = (storeId) => [...feedbackKeys.all, 'store-rating', storeId];
export const productRatingKey = (productId) => [...feedbackKeys.all, 'product-rating', productId];
export const sellerRatingKey = (orderId) => [...feedbackKeys.all, 'seller-rating', orderId];

/** A rating's moderation status (backend `status`): shown and editable, or hidden by a moderator. */
export const RatingStatus = Object.freeze({ PUBLISHED: 'published', HIDDEN: 'hidden' });

const isScore = (value) => Number.isInteger(value) && value >= 1 && value <= 5;
const count = (value) => (Number.isInteger(value) && value >= 0 ? value : null);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
/** A JSON number or a decimal string between 0 and 5, or null. */
function average(value) {
  const n = typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 5 ? n : null;
}

/**
 * `{ count, average, counts }` for a store or product summary, or null when the response is unusable. `count` is
 * `ratingCount` (store) or `reviewCount` (product). No rating at all gives `average: null`.
 */
export function toRatingSummary(raw) {
  const total = count(raw?.ratingCount ?? raw?.reviewCount);
  const mean = average(raw?.averageRating);
  if (total === null || mean === null) return null;
  const counts = {};
  for (let star = 1; star <= 5; star += 1) counts[star] = count(raw?.ratingCounts?.[String(star)]) ?? 0;
  return { count: total, average: total > 0 ? mean : null, counts };
}

export async function fetchStoreRatingSummary(apiClient, storeId, { signal } = {}) {
  const { data } = await apiClient.get(`/stores/${encodeURIComponent(storeId)}/rating-summary`, { signal });
  return toRatingSummary(data);
}

export async function fetchProductRatingSummary(apiClient, productId, { signal } = {}) {
  const { data } = await apiClient.get(`/products/${encodeURIComponent(productId)}/rating-summary`, { signal });
  return toRatingSummary(data);
}

/** `{ id, storeId, orderId, overall, deliverySpeed, packaging, status, version }`, or null when unusable. */
export function toSellerRating(raw) {
  const id = text(raw?.id);
  const optional = (value) => (isScore(value) ? value : null);
  if (!id || !isScore(raw?.overall) || !Number.isInteger(raw?.version) || raw.version < 1) return null;
  return {
    id,
    storeId: text(raw.storeId) || null,
    orderId: text(raw.orderId) || null,
    overall: raw.overall,
    deliverySpeed: optional(raw.deliverySpeed),
    packaging: optional(raw.packaging),
    status: raw.status === RatingStatus.HIDDEN ? RatingStatus.HIDDEN : RatingStatus.PUBLISHED,
    version: raw.version,
  };
}

/** The scores to send, or null when `overall` is missing or a score is not a whole number 1 to 5. */
export function toSellerRatingInput({ overall, deliverySpeed = null, packaging = null } = {}) {
  if (!isScore(overall) || (deliverySpeed !== null && !isScore(deliverySpeed)) || (packaging !== null && !isScore(packaging))) return null;
  return { overall, ...(deliverySpeed !== null ? { deliverySpeed } : {}), ...(packaging !== null ? { packaging } : {}) };
}

/** The order's seller rating, or null when it has none (`404`). */
export async function fetchSellerRating(apiClient, orderId, { signal } = {}) {
  try {
    const { data } = await apiClient.get(`/orders/${encodeURIComponent(orderId)}/seller-rating`, { signal });
    return toSellerRating(data);
  } catch (error) {
    if (error?.kind === ErrorKind.NOT_FOUND) return null;
    throw error;
  }
}

export async function submitSellerRating(apiClient, orderId, scores) {
  const body = toSellerRatingInput(scores);
  if (!body) throw new TypeError('A seller rating needs an overall score from 1 to 5');
  const { data } = await apiClient.post(`/orders/${encodeURIComponent(orderId)}/seller-rating`, body);
  return toSellerRating(data);
}

/** Sends only the scores that differ from `current`; returns the stored rating. */
export async function editSellerRating(apiClient, current, scores) {
  const changes = {};
  for (const key of ['overall', 'deliverySpeed', 'packaging']) {
    if (scores[key] === undefined || scores[key] === current[key]) continue;
    if (!isScore(scores[key])) throw new TypeError(`${key} must be a whole number from 1 to 5`);
    changes[key] = scores[key];
  }
  if (Object.keys(changes).length === 0) throw new TypeError('The edit changes nothing');
  const { data } = await apiClient.patch(`/seller-ratings/${encodeURIComponent(current.id)}`, { version: current.version, ...changes });
  return toSellerRating(data);
}

export async function withdrawSellerRating(apiClient, ratingId) {
  await apiClient.delete(`/seller-ratings/${encodeURIComponent(ratingId)}`);
}

const signedIn = () => useSessionStore.getState().status === SessionStatus.SIGNED_IN;

/** A stall's rating from its profile's `storeId`; null while unknown. A failure leaves the block hidden (ADR-015 D3). */
export function useStoreRating(storeId) {
  const apiClient = useApiClient();
  return useQuery({
    queryKey: storeRatingKey(storeId),
    queryFn: ({ signal }) => fetchStoreRatingSummary(apiClient, storeId, { signal }),
    enabled: Boolean(storeId),
    retry: 1,
  });
}

/** The signed-in buyer's seller rating of an order (null = none yet), only when `enabled`. */
export function useSellerRating(orderId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  const status = useSessionStore((s) => s.status);
  return useQuery({
    queryKey: sellerRatingKey(orderId),
    queryFn: ({ signal }) => fetchSellerRating(apiClient, orderId, { signal }),
    enabled: enabled && Boolean(orderId) && status === SessionStatus.SIGNED_IN,
  });
}

/**
 * Create, edit and withdraw a seller rating. A write refreshes the order's rating, the order and the store's
 * summary (ADR-015 D11). `storeId` is the order's store.
 */
export function useSellerRatingMutations(orderId, storeId) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: sellerRatingKey(orderId) }),
    queryClient.invalidateQueries({ queryKey: orderKeys.detail(orderId) }),
    storeId ? queryClient.invalidateQueries({ queryKey: storeRatingKey(storeId) }) : null,
  ]);
  const options = { onSettled: refresh };
  return {
    submit: useMutation({ mutationFn: (scores) => submitSellerRating(apiClient, orderId, scores), ...options }),
    edit: useMutation({ mutationFn: ({ current, scores }) => editSellerRating(apiClient, current, scores), ...options }),
    withdraw: useMutation({ mutationFn: (ratingId) => withdrawSellerRating(apiClient, ratingId), ...options }),
    signedIn,
  };
}

/**
 * The buyer's seller rating of one order, ready for a screen (ADR-015 D4, D9): the stored rating (null = none),
 * the actions, and the last refusal as a `FeedbackProblem`. Reads only when the order is completed; the backend
 * refuses the write for any other order (`422`).
 * @param {{ orderId: string, storeId: string|null, completed: boolean }} order
 */
export function useSellerRatingFlow({ orderId, storeId, completed }) {
  const query = useSellerRating(orderId, { enabled: completed });
  const { submit, edit, withdraw } = useSellerRatingMutations(orderId, storeId);
  const [problem, setProblem] = useState(null);
  const run = (mutation, operation) => async (input) => {
    setProblem(null);
    try {
      await mutation.mutateAsync(input);
      return true;
    } catch (error) {
      setProblem(feedbackProblem(error, { operation }));
      return false;
    }
  };
  return {
    completed,
    rating: query.data ?? null,
    isLoading: completed && query.isPending && query.fetchStatus !== 'idle',
    loadFailed: query.isError,
    reload: () => query.refetch(),
    busy: submit.isPending || edit.isPending || withdraw.isPending,
    problem,
    clearProblem: () => setProblem(null),
    submit: run(submit, 'submit'),
    edit: run(edit, 'edit'),
    withdraw: run(withdraw, 'withdraw'),
  };
}

/** A product's review summary, read only when `enabled` (the buyer opened its review panel; ADR-015 D7). */
export function useProductRating(productId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  return useQuery({
    queryKey: productRatingKey(productId),
    queryFn: ({ signal }) => fetchProductRatingSummary(apiClient, productId, { signal }),
    enabled: enabled && Boolean(productId),
    retry: 1,
  });
}
