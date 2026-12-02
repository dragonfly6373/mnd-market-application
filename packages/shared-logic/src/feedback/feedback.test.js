import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorKind, createStorefrontApiClient } from '../api/storefront-api.js';
import { MOCK_REVIEWED_PRODUCT, createStorefrontMockFetch } from '../mocks/index.js';
import { useSessionStore } from '../stores/session-store.js';
import {
  RatingStatus,
  editSellerRating,
  fetchProductRatingSummary,
  fetchSellerRating,
  fetchStoreRatingSummary,
  submitSellerRating,
  toRatingSummary,
  toSellerRating,
  toSellerRatingInput,
  withdrawSellerRating,
} from './ratings.js';
import {
  REPORT_REASONS,
  editReview,
  fetchMyReviews,
  fetchProductReviewsPage,
  reportReview,
  setHelpfulVote,
  submitReview,
  toMyReview,
  toPublicReview,
  toReview,
  validateReview,
  withdrawReview,
} from './reviews.js';
import { FeedbackProblem, feedbackProblem, feedbackProblemText } from './refusals.js';

// ADR-015 against the feedback mock (the built E16-T03, T04, T07, T09 routes; R25 is provisional for the line ID).
const COMPLETED = 'order_mock_past_1'; // a completed order of `st_mock_lunch`, variant var_mock_06_1
const PREPARING = 'order_mock_past_4';
const LINE = `${COMPLETED}:var_mock_06_1`;

function client() {
  const fetchImpl = vi.fn(createStorefrontMockFetch());
  return createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl });
}
const signIn = () => useSessionStore.getState().signIn('id-token-1');
const failureOf = async (promise) => promise.then(() => null, (error) => error);

beforeEach(() => {
  useSessionStore.getState().signOut?.();
});

describe('toRatingSummary', () => {
  it('reads a store or a product summary and keeps no average without ratings', () => {
    expect(toRatingSummary({ ratingCount: 37, averageRating: 4.46, ratingCounts: { 5: 22, 4: 11, 3: 3, 2: 1, 1: 0 } })).toEqual({ count: 37, average: 4.46, counts: { 1: 0, 2: 1, 3: 3, 4: 11, 5: 22 } });
    expect(toRatingSummary({ reviewCount: 2, averageRating: '4.50', ratingCounts: {} })).toMatchObject({ count: 2, average: 4.5 });
    expect(toRatingSummary({ ratingCount: 0, averageRating: 0, ratingCounts: {} })).toEqual({ count: 0, average: null, counts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
  });
  it('rejects an unusable summary', () => {
    expect(toRatingSummary(null)).toBeNull();
    expect(toRatingSummary({ ratingCount: -1, averageRating: 4 })).toBeNull();
    expect(toRatingSummary({ ratingCount: 3, averageRating: 7 })).toBeNull();
    expect(toRatingSummary({ ratingCount: 3, averageRating: 'x' })).toBeNull();
  });
});

describe('seller rating adapters', () => {
  it('reads the built keys and treats an unknown status as published', () => {
    expect(toSellerRating({ id: 'sr', storeId: 's', orderId: 'o', overall: 4, deliverySpeed: null, packaging: 5, status: 'published', version: 2 })).toEqual({ id: 'sr', storeId: 's', orderId: 'o', overall: 4, deliverySpeed: null, packaging: 5, status: RatingStatus.PUBLISHED, version: 2 });
    expect(toSellerRating({ id: 'sr', overall: 4, status: 'hidden', version: 1 }).status).toBe(RatingStatus.HIDDEN);
    expect(toSellerRating({ id: 'sr', overall: 9, version: 1 })).toBeNull();
    expect(toSellerRating({ overall: 4, version: 1 })).toBeNull();
  });
  it('sends only valid scores', () => {
    expect(toSellerRatingInput({ overall: 5, packaging: 3 })).toEqual({ overall: 5, packaging: 3 });
    expect(toSellerRatingInput({ overall: 0 })).toBeNull();
    expect(toSellerRatingInput({ overall: 3, deliverySpeed: 6 })).toBeNull();
  });
  it('rates, reads, edits with the version and withdraws a completed order', async () => {
    signIn();
    const api = client();
    expect(await fetchSellerRating(api, COMPLETED)).toBeNull();
    const created = await submitSellerRating(api, COMPLETED, { overall: 4, deliverySpeed: 5 });
    expect(created).toMatchObject({ overall: 4, deliverySpeed: 5, packaging: null, version: 1 });
    expect(await fetchSellerRating(api, COMPLETED)).toMatchObject({ id: created.id });
    const edited = await editSellerRating(api, created, { overall: 2, deliverySpeed: 5 });
    expect(edited).toMatchObject({ overall: 2, version: 2 });
    await expect(editSellerRating(api, edited, { overall: 2 })).rejects.toThrow('changes nothing');
    await withdrawSellerRating(api, created.id);
    expect(await fetchSellerRating(api, COMPLETED)).toBeNull();
  });
  it('moves the store summary with the ratings', async () => {
    signIn();
    const api = client();
    const before = await fetchStoreRatingSummary(api, 'st_mock_lunch');
    expect(before.count).toBe(37);
    await submitSellerRating(api, COMPLETED, { overall: 5 });
    expect((await fetchStoreRatingSummary(api, 'st_mock_lunch')).count).toBe(38);
    expect(await fetchStoreRatingSummary(api, 'st_mock_morning')).toEqual({ count: 0, average: null, counts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
  });
  it('refuses as the built backend does: undelivered 422, second rating 409, stale edit 409, key-only 403', async () => {
    const api = client();
    expect((await failureOf(submitSellerRating(api, COMPLETED, { overall: 4 }))).kind).toBe(ErrorKind.FORBIDDEN);
    signIn();
    expect((await failureOf(submitSellerRating(api, PREPARING, { overall: 4 }))).kind).toBe(ErrorKind.UNPROCESSABLE);
    const created = await submitSellerRating(api, COMPLETED, { overall: 4 });
    expect((await failureOf(submitSellerRating(api, COMPLETED, { overall: 3 }))).kind).toBe(ErrorKind.CONFLICT);
    await editSellerRating(api, created, { overall: 3 });
    expect((await failureOf(editSellerRating(api, created, { overall: 1 }))).kind).toBe(ErrorKind.CONFLICT);
    expect(await fetchSellerRating(api, 'order_unknown')).toBeNull(); // built: an unknown order and an unrated one are both 404
  });
});

describe('review adapters', () => {
  it('reads a public review without any reviewer identity', () => {
    const review = toPublicReview({ id: 'rv', productId: 'p', rating: 5, title: ' ', body: ' Ngon ', verifiedPurchase: true, publishedAt: '2026-11-23T05:30:00Z', edited: false, helpfulCount: 3, storeReply: { body: 'Cảm ơn', repliedAt: '2026-11-23T06:00:00Z', edited: false }, customerId: 'cus_1', reviewer: 'x' });
    expect(review).toEqual({ id: 'rv', rating: 5, title: null, body: 'Ngon', verifiedPurchase: true, publishedAt: '2026-11-23T05:30:00Z', edited: false, helpfulCount: 3, storeReply: { body: 'Cảm ơn', repliedAt: '2026-11-23T06:00:00Z', edited: false } });
    expect(toPublicReview({ id: 'rv', rating: 6, body: 'x' })).toBeNull();
    expect(toPublicReview({ id: 'rv', rating: 4, body: '' })).toBeNull();
  });
  it('validates the body length after trimming, the rating and the title', () => {
    expect(validateReview({ rating: 4, body: '         ' }).errors.body).toMatch('10');
    expect(validateReview({ rating: 4, body: 'a'.repeat(2001) }).errors.body).toMatch('2000');
    expect(validateReview({ body: 'a'.repeat(10) }).errors.rating).toBeTruthy();
    expect(validateReview({ rating: 3, title: 't'.repeat(151), body: 'a'.repeat(10) }).errors.title).toMatch('150');
    expect(validateReview({ rating: 3, title: ' Ngon ', body: ' ' + 'a'.repeat(10) + ' ' })).toEqual({ ok: true, value: { rating: 3, title: 'Ngon', body: 'a'.repeat(10) } });
  });
  it('reads the seeded public review with its store reply and pages by sort', async () => {
    const api = client();
    const page = await fetchProductReviewsPage(api, MOCK_REVIEWED_PRODUCT);
    expect(page).toMatchObject({ page: 0, hasMore: false, total: 1 });
    expect(page.reviews[0]).toMatchObject({ rating: 5, helpfulCount: 3, storeReply: { body: expect.any(String) } });
    expect((await failureOf(fetchProductReviewsPage(api, MOCK_REVIEWED_PRODUCT, { sort: 'nonsense' }))).kind).toBe(ErrorKind.VALIDATION);
    expect((await fetchProductRatingSummary(api, MOCK_REVIEWED_PRODUCT)).count).toBe(1);
  });
  it('writes, edits and withdraws a review of a delivered line, and refuses a duplicate', async () => {
    signIn();
    const api = client();
    const input = { orderId: COMPLETED, orderItemId: LINE, rating: 4, title: 'Ổn', body: 'Món ngon, giao đúng giờ.' };
    const created = toReview(await submitReview(api, input));
    expect(created).toMatchObject({ rating: 4, version: 1, status: 'published' });
    expect((await failureOf(submitReview(api, input))).kind).toBe(ErrorKind.CONFLICT);
    const edited = await editReview(api, created, { rating: 5, title: '', body: input.body });
    expect(edited).toMatchObject({ rating: 5, title: null, version: 2 });
    await expect(editReview(api, edited, { rating: 5, title: '', body: input.body })).rejects.toThrow('changes nothing');
    expect((await failureOf(editReview(api, created, { rating: 1, title: '', body: input.body }))).kind).toBe(ErrorKind.CONFLICT);
    await withdrawReview(api, created.id);
    expect(toReview(await submitReview(api, input))).toMatchObject({ version: 1 });
  });
  it('refuses a review of an undelivered line (422) and an invalid one before sending', async () => {
    signIn();
    const api = client();
    const line = { orderId: PREPARING, orderItemId: `${PREPARING}:var_mock_01_1`, rating: 4, body: 'Món ngon, giao đúng giờ.' };
    expect(((await failureOf(submitReview(api, line))) ?? {}).kind).toBe(ErrorKind.UNPROCESSABLE);
    await expect(submitReview(api, { ...line, body: 'ngắn' })).rejects.toThrow('not valid');
  });
  it('votes idempotently, refuses a vote on the own review, and reports once', async () => {
    signIn();
    const api = client();
    expect(await setHelpfulVote(api, 'rv_mock_other', true)).toEqual({ helpfulCount: 4, voted: true });
    expect(await setHelpfulVote(api, 'rv_mock_other', true)).toEqual({ helpfulCount: 4, voted: true });
    expect(await setHelpfulVote(api, 'rv_mock_other', false)).toEqual({ helpfulCount: 3, voted: false });
    const own = await submitReview(api, { orderId: COMPLETED, orderItemId: LINE, rating: 4, body: 'Món ngon, giao đúng giờ.' });
    const refusal = await failureOf(setHelpfulVote(api, own.id, true));
    expect(refusal.kind).toBe(ErrorKind.FORBIDDEN);
    expect(feedbackProblem(refusal, { operation: 'vote' })).toBe(FeedbackProblem.OWN_REVIEW);
    await reportReview(api, 'rv_mock_other', { reasonCode: REPORT_REASONS[0].value, note: ' spam ' });
    expect((await failureOf(reportReview(api, 'rv_mock_other', { reasonCode: 'other' }))).kind).toBe(ErrorKind.CONFLICT);
    await expect(reportReview(api, 'rv_mock_other', { reasonCode: 'unknown' })).rejects.toThrow('Unknown report reason');
    await expect(reportReview(api, 'rv_mock_other', { reasonCode: 'other', note: 'x'.repeat(501) })).rejects.toThrow('at most 500');
  });
});

describe('the buyer\'s reviews of an order (backend E16-T26, ADR-018 D2)', () => {
  it('reads the plain array of the caller\'s active reviews, with their text, by order', async () => {
    signIn();
    const api = client();
    expect(await fetchMyReviews(api, COMPLETED)).toEqual([]);
    const created = await submitReview(api, { orderId: COMPLETED, orderItemId: LINE, rating: 4, title: 'Ổn', body: 'Món ngon, giao đúng giờ.' });
    expect(await fetchMyReviews(api, COMPLETED)).toEqual([{ id: created.id, orderItemId: LINE, rating: 4, title: 'Ổn', body: 'Món ngon, giao đúng giờ.', status: 'published', version: 1 }]);
    expect(await fetchMyReviews(api, 'order_mock_past_2')).toEqual([]);
    await withdrawReview(api, created.id);
    expect(await fetchMyReviews(api, COMPLETED)).toEqual([]);
  });
  it('refuses a blank order ID with 400 and an anonymous caller with 403', async () => {
    const api = client();
    expect((await failureOf(fetchMyReviews(api, COMPLETED))).kind).toBe(ErrorKind.FORBIDDEN);
    signIn();
    expect((await failureOf(fetchMyReviews(api, ' '))).kind).toBe(ErrorKind.VALIDATION);
  });
  it('drops a review without a line ID or text', () => {
    expect(toMyReview({ id: 'rv', orderItemId: 'l1', rating: 5, title: null, body: 'Ngon quá', status: 'hidden', version: 3 })).toMatchObject({ status: 'hidden', title: null });
    expect(toMyReview({ id: 'rv', rating: 5, body: 'Ngon quá', version: 1 })).toBeNull();
    expect(toMyReview({ id: 'rv', orderItemId: 'l1', rating: 5, body: '', version: 1 })).toBeNull();
  });
});

describe('the built refusal reasons (backend E16-T24)', () => {
  const reasonOf = (error) => error.errors[0].reason;
  it('sends the additive reason next to the unchanged status', async () => {
    signIn();
    const api = client();
    const input = { orderId: COMPLETED, orderItemId: LINE, rating: 4, body: 'Món ngon, giao đúng giờ.' };
    const created = await submitReview(api, input);
    const duplicate = await failureOf(submitReview(api, input));
    expect([duplicate.status, reasonOf(duplicate), feedbackProblem(duplicate)]).toEqual([409, 'duplicate', FeedbackProblem.ALREADY_DONE]);
    await editReview(api, created, { rating: 5, title: '', body: input.body });
    const stale = await failureOf(editReview(api, created, { rating: 1, title: '', body: input.body }));
    expect([stale.status, reasonOf(stale), feedbackProblem(stale, { operation: 'edit' })]).toEqual([409, 'staleVersion', FeedbackProblem.CHANGED]);
    const undelivered = await failureOf(submitReview(api, { ...input, orderId: PREPARING, orderItemId: `${PREPARING}:var_mock_01_1` }));
    expect([undelivered.status, reasonOf(undelivered)]).toEqual([422, 'unverified']);
    const own = await failureOf(setHelpfulVote(api, created.id, true));
    expect([own.status, reasonOf(own)]).toEqual([403, 'ownReview']);
    const missing = await failureOf(withdrawReview(api, 'rv_none'));
    expect([missing.status, reasonOf(missing)]).toEqual([404, 'notFound']);
  });
});

describe('feedbackProblem', () => {
  const entry = (status, reason) => ({ kind: { 400: ErrorKind.VALIDATION, 401: ErrorKind.UNAUTHORIZED, 403: ErrorKind.FORBIDDEN, 404: ErrorKind.NOT_FOUND, 409: ErrorKind.CONFLICT, 422: ErrorKind.UNPROCESSABLE, 0: ErrorKind.NETWORK }[status], errors: reason ? [{ code: 'X', message: 'whatever', reason }] : [] });
  it('maps the status when the backend sends no reason (built, before R27)', () => {
    expect(feedbackProblem(entry(422))).toBe(FeedbackProblem.NOT_DELIVERED);
    expect(feedbackProblem(entry(409))).toBe(FeedbackProblem.ALREADY_DONE);
    expect(feedbackProblem(entry(409), { operation: 'edit' })).toBe(FeedbackProblem.CHANGED);
    expect(feedbackProblem(entry(401))).toBe(FeedbackProblem.SIGN_IN);
    expect(feedbackProblem(entry(0))).toBe(FeedbackProblem.OFFLINE);
    expect(feedbackProblem(undefined)).toBe(FeedbackProblem.FAILED);
  });
  it('reads the additive reason first and never the message', () => {
    expect(feedbackProblem(entry(409, 'hidden'), { operation: 'edit' })).toBe(FeedbackProblem.HIDDEN);
    expect(feedbackProblem(entry(409, 'staleVersion'))).toBe(FeedbackProblem.CHANGED);
    expect(feedbackProblem(entry(409, 'alreadyReported'))).toBe(FeedbackProblem.ALREADY_DONE);
    expect(feedbackProblem(entry(409, 'someFutureReason'))).toBe(FeedbackProblem.ALREADY_DONE);
  });
  it('has a Vietnamese line for every problem', () => {
    for (const problem of Object.values(FeedbackProblem)) expect(feedbackProblemText(problem)).toMatch(/[.]$/);
  });
});
