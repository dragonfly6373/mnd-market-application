// Product reviews (Storefront SAD §4 J9, ADR-015 D5, D7, D8). Built backend routes (Feedback SAD §6, §11.6;
// backend E16-T03, E16-T04, E16-T09; the built code is the contract):
// - `GET /products/{productId}/reviews?page&limit&sort` (storefront key or a person), `limit` 1–100, `sort` one
//   of `newest|oldest|highest|lowest|most_helpful`; rows `{id, productId, variantId, rating, title, body,
//   verifiedPurchase, publishedAt, edited, helpfulCount, storeReply {body, repliedAt, edited}}`. There is no
//   reviewer name or ID, and none is shown.
// - `POST /reviews {orderId, orderItemId, rating, title?, body}` (`201`), `PATCH /reviews/{id} {version, rating?,
//   title?, body?}`, `DELETE /reviews/{id}` (`204`); the stored review is `{id, storeId, productId, variantId,
//   orderId, orderItemId, rating, title, body, status, verifiedPurchase, version, publishedAt, createdAt,
//   updatedAt}`. The body is 10 to 2000 characters after trimming, the title at most 150.
// - `PUT|DELETE /reviews/{id}/helpful-vote` → `{reviewId, helpfulCount, voted}`; `POST /reviews/{id}/reports
//   {reasonCode, note?}` (`201`), reasons `spam, offensive, off_topic, personal_data, other`, note at most 500.
// Review text and report notes are personal content: held in component state and the query cache only, never
// logged or stored (ADR-015 D11).
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useApiClient } from '../api/storefront-api.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { feedbackKeys, productRatingKey, useProductRating } from './ratings.js';
import { FeedbackProblem, feedbackProblem } from './refusals.js';

export const productReviewsKey = (productId, sort) => [...feedbackKeys.all, 'product-reviews', productId, sort];

export const myReviewsKey = (orderId) => [...feedbackKeys.all, 'my-reviews', orderId];

export const BODY_MIN = 10;
export const BODY_MAX = 2000;
export const TITLE_MAX = 150;
export const NOTE_MAX = 500;
export const REVIEWS_PAGE_SIZE = 10;

/** The sort orders the backend accepts, with their Vietnamese labels. */
export const REVIEW_SORTS = Object.freeze([
  { value: 'newest', label: 'Mới nhất' },
  { value: 'most_helpful', label: 'Hữu ích nhất' },
  { value: 'highest', label: 'Cao nhất' },
  { value: 'lowest', label: 'Thấp nhất' },
]);

/** The report reasons the backend accepts, with their Vietnamese labels. */
export const REPORT_REASONS = Object.freeze([
  { value: 'spam', label: 'Spam hoặc quảng cáo' },
  { value: 'offensive', label: 'Ngôn từ xúc phạm' },
  { value: 'off_topic', label: 'Không liên quan đến món' },
  { value: 'personal_data', label: 'Lộ thông tin cá nhân' },
  { value: 'other', label: 'Lý do khác' },
]);

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const isScore = (value) => Number.isInteger(value) && value >= 1 && value <= 5;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const instant = (value) => (typeof value === 'string' && ISO_INSTANT.test(value) && Number.isFinite(Date.parse(value)) ? value : null);

/** A published review for the product's list, or null when unusable. */
export function toPublicReview(raw) {
  const id = text(raw?.id);
  const body = text(raw?.body);
  if (!id || !isScore(raw?.rating) || !body) return null;
  const reply = raw.storeReply && text(raw.storeReply.body)
    ? { body: text(raw.storeReply.body), repliedAt: instant(raw.storeReply.repliedAt), edited: raw.storeReply.edited === true }
    : null;
  return {
    id,
    rating: raw.rating,
    title: text(raw.title) || null,
    body,
    verifiedPurchase: raw.verifiedPurchase === true,
    publishedAt: instant(raw.publishedAt),
    edited: raw.edited === true,
    helpfulCount: Number.isInteger(raw.helpfulCount) && raw.helpfulCount >= 0 ? raw.helpfulCount : 0,
    storeReply: reply,
  };
}

/** The author's review after a write: `{ id, orderItemId, rating, title, body, status, version }`, or null. */
export function toReview(raw) {
  const id = text(raw?.id);
  if (!id || !isScore(raw?.rating) || !Number.isInteger(raw?.version) || raw.version < 1) return null;
  return {
    id,
    orderItemId: text(raw.orderItemId) || null,
    rating: raw.rating,
    title: text(raw.title) || null,
    body: text(raw.body),
    status: raw.status === 'hidden' ? 'hidden' : 'published',
    version: raw.version,
  };
}

/**
 * The checked review fields: `{ ok: true, value }` with the trimmed text, or `{ ok: false, errors }` keyed by field
 * (`rating`, `title`, `body`) with Vietnamese messages. The backend checks again.
 */
export function validateReview({ rating, title = '', body = '' } = {}) {
  const errors = {};
  if (!isScore(rating)) errors.rating = 'Vui lòng chọn số sao.';
  const trimmedTitle = String(title ?? '').trim();
  if (trimmedTitle.length > TITLE_MAX) errors.title = `Tiêu đề tối đa ${TITLE_MAX} ký tự.`;
  const trimmedBody = String(body ?? '').trim();
  if (trimmedBody.length < BODY_MIN) errors.body = `Nội dung cần ít nhất ${BODY_MIN} ký tự.`;
  else if (trimmedBody.length > BODY_MAX) errors.body = `Nội dung tối đa ${BODY_MAX} ký tự.`;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { rating, title: trimmedTitle, body: trimmedBody } };
}

/** One page of a product's published reviews. */
export async function fetchProductReviewsPage(apiClient, productId, { page = 0, limit = REVIEWS_PAGE_SIZE, sort = 'newest', signal } = {}) {
  const { data, meta } = await apiClient.get(`/products/${encodeURIComponent(productId)}/reviews`, { query: { page, limit, sort }, signal });
  const raw = Array.isArray(data) ? data : [];
  const hasMore = meta && Number.isFinite(meta.total) && Number.isFinite(meta.limit) ? (page + 1) * meta.limit < meta.total : raw.length >= limit;
  return { reviews: raw.map(toPublicReview).filter(Boolean), page, hasMore, total: Number.isFinite(meta?.total) ? meta.total : null };
}

export async function submitReview(apiClient, { orderId, orderItemId, rating, title, body }) {
  const checked = validateReview({ rating, title, body });
  if (!checked.ok) throw new TypeError('The review is not valid');
  const { data } = await apiClient.post('/reviews', { orderId, orderItemId, rating: checked.value.rating, ...(checked.value.title ? { title: checked.value.title } : {}), body: checked.value.body });
  return toReview(data);
}

/** Sends only the fields that differ from `current` (a blank title clears it); returns the stored review. */
export async function editReview(apiClient, current, { rating, title, body }) {
  const checked = validateReview({ rating, title, body });
  if (!checked.ok) throw new TypeError('The review is not valid');
  const changes = {};
  if (checked.value.rating !== current.rating) changes.rating = checked.value.rating;
  if (checked.value.title !== (current.title ?? '')) changes.title = checked.value.title;
  if (checked.value.body !== current.body) changes.body = checked.value.body;
  if (Object.keys(changes).length === 0) throw new TypeError('The edit changes nothing');
  const { data } = await apiClient.patch(`/reviews/${encodeURIComponent(current.id)}`, { version: current.version, ...changes });
  return toReview(data);
}

export async function withdrawReview(apiClient, reviewId) {
  await apiClient.delete(`/reviews/${encodeURIComponent(reviewId)}`);
}

/** `{ helpfulCount, voted }` after the call. */
export async function setHelpfulVote(apiClient, reviewId, voted) {
  const path = `/reviews/${encodeURIComponent(reviewId)}/helpful-vote`;
  const { data } = voted ? await apiClient.put(path) : await apiClient.delete(path);
  return { helpfulCount: Number.isInteger(data?.helpfulCount) && data.helpfulCount >= 0 ? data.helpfulCount : 0, voted: data?.voted === true };
}

/** Reports a review; `note` is optional and never logged. */
export async function reportReview(apiClient, reviewId, { reasonCode, note = '' }) {
  if (!REPORT_REASONS.some((reason) => reason.value === reasonCode)) throw new TypeError('Unknown report reason');
  const trimmed = String(note ?? '').trim();
  if (trimmed.length > NOTE_MAX) throw new TypeError(`The note is at most ${NOTE_MAX} characters`);
  await apiClient.post(`/reviews/${encodeURIComponent(reviewId)}/reports`, { reasonCode, ...(trimmed ? { note: trimmed } : {}) });
}

/** A product's published reviews, paged, read only when `enabled` (the buyer opened the panel). */
export function useProductReviews(productId, { sort = 'newest', enabled = true } = {}) {
  const apiClient = useApiClient();
  return useInfiniteQuery({
    queryKey: productReviewsKey(productId, sort),
    queryFn: ({ pageParam = 0, signal }) => fetchProductReviewsPage(apiClient, productId, { page: pageParam, sort, signal }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: enabled && Boolean(productId),
  });
}

/**
 * The buyer's own active reviews of one order, `{ id, orderItemId, rating, title, body, status, version }` (backend
 * E16-T26, ADR-075 D4; ADR-018 D2). `hidden` carries no moderation reason.
 */
export function toMyReview(raw) {
  const review = toReview(raw);
  const body = text(raw?.body);
  return review && review.orderItemId && body ? { ...review, body } : null;
}

export async function fetchMyReviews(apiClient, orderId, { signal } = {}) {
  const { data } = await apiClient.get('/me/reviews', { query: { orderId }, signal });
  return (Array.isArray(data) ? data : []).map(toMyReview).filter(Boolean);
}

/** The signed-in buyer's reviews of an order, only when `enabled` (a completed order). */
export function useMyReviews(orderId, { enabled = true } = {}) {
  const apiClient = useApiClient();
  const status = useSessionStore((s) => s.status);
  return useQuery({
    queryKey: myReviewsKey(orderId),
    queryFn: ({ signal }) => fetchMyReviews(apiClient, orderId, { signal }),
    enabled: enabled && Boolean(orderId) && status === SessionStatus.SIGNED_IN,
  });
}

/** Create, edit and withdraw a review; a write refreshes the buyer's reviews, the product's summary and its reviews. */
export function useReviewMutations({ orderId, productId }) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const refresh = () => Promise.all([
    orderId ? queryClient.invalidateQueries({ queryKey: myReviewsKey(orderId) }) : null,
    productId ? queryClient.invalidateQueries({ queryKey: productRatingKey(productId) }) : null,
    productId ? queryClient.invalidateQueries({ queryKey: [...feedbackKeys.all, 'product-reviews', productId] }) : null,
  ]);
  return {
    submit: useMutation({ mutationFn: (input) => submitReview(apiClient, input), onSettled: refresh }),
    edit: useMutation({ mutationFn: ({ current, fields }) => editReview(apiClient, current, fields), onSettled: refresh }),
    withdraw: useMutation({ mutationFn: (reviewId) => withdrawReview(apiClient, reviewId), onSettled: refresh }),
  };
}

/**
 * One order line's review for a screen (ADR-015 D5, D9): the buyer's review of the line (null = none), the actions
 * and the last refusal as a `FeedbackProblem`. `line.id` is the `orderItemId`.
 * @param {{ orderId: string, line: { id: string|null, productId: string|null }, review: object|null }} input
 */
export function useLineReviewFlow({ orderId, line, review }) {
  const { submit, edit, withdraw } = useReviewMutations({ orderId, productId: line.productId });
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
    review,
    busy: submit.isPending || edit.isPending || withdraw.isPending,
    problem,
    clearProblem: () => setProblem(null),
    submit: (fields) => run(submit, 'submit')({ orderId, orderItemId: line.id, ...fields }),
    edit: (fields) => run(edit, 'edit')({ current: review, fields }),
    withdraw: () => run(withdraw, 'withdraw')(review.id),
  };
}

export function useReviewActions() {
  const apiClient = useApiClient();
  return {
    vote: useMutation({ mutationFn: ({ reviewId, voted }) => setHelpfulVote(apiClient, reviewId, voted) }),
    report: useMutation({ mutationFn: ({ reviewId, ...input }) => reportReview(apiClient, reviewId, input) }),
  };
}

/**
 * The public review panel of one product (ADR-015 D7, D8): the summary, the sorted and paged reviews, the buyer's
 * helpful votes of this session and the last refusal per review. Reads nothing until `enabled`. A vote answers
 * `{ helpfulCount, voted }`, which replaces what the list said for that review; the list is not refetched.
 * Problems are `FeedbackProblem`s keyed by review ID. Report notes are passed through and never kept.
 */
export function useProductReviewsPanel(productId, { enabled = true } = {}) {
  const [sort, setSort] = useState('newest');
  const summary = useProductRating(productId, { enabled });
  const list = useProductReviews(productId, { sort, enabled });
  const { vote, report } = useReviewActions();
  const [votes, setVotes] = useState({});
  const [problems, setProblems] = useState({});
  const [reported, setReported] = useState({});
  const settle = (reviewId, problem) => setProblems((current) => ({ ...current, [reviewId]: problem }));

  const reviews = (list.data?.pages ?? []).flatMap((page) => page.reviews).map((review) => {
    const own = votes[review.id];
    return own ? { ...review, helpfulCount: own.helpfulCount, voted: own.voted } : { ...review, voted: false };
  });
  return {
    sort,
    setSort,
    summary: summary.data ?? null,
    reviews,
    isLoading: list.isPending,
    error: list.error ?? null,
    retry: () => list.refetch(),
    hasMore: Boolean(list.hasNextPage),
    isLoadingMore: list.isFetchingNextPage,
    loadMore: () => list.fetchNextPage(),
    problems,
    reported,
    busyId: vote.isPending ? vote.variables?.reviewId ?? null : report.isPending ? report.variables?.reviewId ?? null : null,
    toggleVote: async (review) => {
      settle(review.id, null);
      try {
        const result = await vote.mutateAsync({ reviewId: review.id, voted: !review.voted });
        setVotes((current) => ({ ...current, [review.id]: result }));
        return true;
      } catch (error) {
        settle(review.id, feedbackProblem(error, { operation: 'vote' }));
        return false;
      }
    },
    report: async (reviewId, input) => {
      settle(reviewId, null);
      try {
        await report.mutateAsync({ reviewId, ...input });
        setReported((current) => ({ ...current, [reviewId]: true }));
        return { ok: true, problem: null };
      } catch (error) {
        const problem = feedbackProblem(error, { operation: 'report' });
        if (problem === FeedbackProblem.ALREADY_DONE) setReported((current) => ({ ...current, [reviewId]: true }));
        return { ok: false, problem };
      }
    },
  };
}
