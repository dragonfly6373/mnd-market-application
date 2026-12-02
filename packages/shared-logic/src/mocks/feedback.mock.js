// Feedback routes for development and tests (ADR-015, E03-T01). Fictional data only. They mirror the BUILT backend
// (backend E16-T03, E16-T04, E16-T07, E16-T09; the code is the contract), including its refusals: a status and an
// English message and, since backend E16-T24, the additive `reason`. One buyer; an order is the caller's when it is in the order book.
// - `GET /stores/:storeId/rating-summary`, `GET /products/:productId/rating-summary`: the key or a person, all zero
//   when unrated.
// - Seller rating: person only. `POST` is `422` unless the order is `completed`, `409` for a second rating, `404`
//   for an unknown order. `PATCH` needs the stored `version` (`409` stale), a hidden rating is `409`.
// - `GET /products/:productId/reviews`: paginated, `sort` `newest|oldest|highest|lowest|most_helpful`, `limit` 1–100.
// - `POST /reviews` etc.: as built; the order line ID is the built `items[].id` (backend E08-T20), here
//   `<orderId>:<variantId>`. `GET /me/reviews?orderId=` is built (E16-T26, ADR-075 D4). Refusals carry the built
//   `reason` (E16-T24).
// A mock "other buyer" review is seeded for the first product so the helpful vote and the report have a target;
// the caller's own reviews refuse a helpful vote with `403`.
const envelope = (data, meta = null) => ({ data, meta, errors: [] });
// The built refusals (backend E16-T24, ADR-075 D2) carry the additive `reason` of ADR-069 next to the unchanged status,
// code and message. A refusal of the security filter (no session) has none.
const REASONS = [
  [/already reported/i, 'alreadyReported'], [/own review/i, 'ownReview'], [/hidden/i, 'hidden'], [/was changed|stale/i, 'staleVersion'],
  [/already has a/i, 'duplicate'], [/delivered/i, 'unverified'], [/not belong/i, 'notOwner'], [/not found|has no seller rating/i, 'notFound'],
  [/must be|changes nothing|one of|at most/i, 'invalid'],
];
const failure = (status, code, message) => {
  const reason = REASONS.find(([pattern]) => pattern.test(message))?.[1];
  return { status, body: { data: null, meta: null, errors: [{ code, message, ...(reason ? { reason } : {}) }] } };
};
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const keyOrBearer = (headers) => bearer(headers) || Boolean(headers.get('X-API-Key'));
const NOW = '2026-11-23T05:30:00Z';

/** The seeded rating counts per store: only the lunch stall has ratings, as the quoted stall in the demo. */
export const MOCK_STORE_RATING_COUNTS = Object.freeze({ st_mock_lunch: Object.freeze({ 1: 0, 2: 1, 3: 3, 4: 11, 5: 22 }) });
/** The product that has one seeded review by another buyer. */
export const MOCK_REVIEWED_PRODUCT = 'prod_mock_07';

const average = (counts) => {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const sum = Object.entries(counts).reduce((a, [star, n]) => a + Number(star) * n, 0);
  return { total, mean: total === 0 ? 0 : Math.round((sum / total) * 100) / 100 };
};
const zero = () => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
const isScore = (v) => Number.isInteger(v) && v >= 1 && v <= 5;

/** The reviews of one mock instance, by review id (a seam so a test can seed or inspect them). */
export function createReviewLedger() {
  return { reviews: new Map() };
}

/**
 * @param {{ book: { orders: Map<string, object> }, ledger?: ReturnType<typeof createReviewLedger> }} options the order
 *   book, for ownership and delivery, and the review ledger the order detail reads
 */
export function feedbackRoutes({ book, ledger = createReviewLedger() }) {
  let sequence = 0;
  const nextId = (prefix) => `${prefix}_mock_${++sequence}`;
  const storeCounts = new Map(Object.entries(MOCK_STORE_RATING_COUNTS).map(([k, v]) => [k, { ...v }]));
  const sellerRatings = new Map(); // by order id
  const { reviews } = ledger; // by review id; `authorIsCaller` marks the caller's own
  const productCounts = new Map();
  const votes = new Set();
  const reports = new Set();

  const seedId = 'rv_mock_other';
  reviews.set(seedId, { id: seedId, productId: MOCK_REVIEWED_PRODUCT, variantId: null, rating: 5, title: 'Rất ngon', body: 'Món nóng, vừa miệng, giao nhanh. Sẽ ủng hộ tiếp.', status: 'published', verifiedPurchase: true, version: 1, publishedAt: NOW, helpfulCount: 3, reply: { body: 'Cảm ơn bạn đã ủng hộ!', repliedAt: NOW, version: 1 }, authorIsCaller: false });
  productCounts.set(MOCK_REVIEWED_PRODUCT, { ...zero(), 5: 1 });

  const bump = (counts, from, to) => {
    if (from) counts[from] -= 1;
    if (to) counts[to] += 1;
  };
  const storeBucket = (storeId) => {
    if (!storeCounts.has(storeId)) storeCounts.set(storeId, zero());
    return storeCounts.get(storeId);
  };
  const productBucket = (productId) => {
    if (!productCounts.has(productId)) productCounts.set(productId, zero());
    return productCounts.get(productId);
  };
  const order = (orderId) => book.orders.get(orderId);
  const needSession = ({ headers }) => (bearer(headers) ? null : failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required'));
  const ratingBody = (r) => ({ id: r.id, storeId: r.storeId, orderId: r.orderId, overall: r.overall, deliverySpeed: r.deliverySpeed ?? null, packaging: r.packaging ?? null, status: r.status, version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt });
  const reviewBody = (r) => ({ id: r.id, storeId: r.storeId ?? null, productId: r.productId, variantId: r.variantId, orderId: r.orderId ?? null, orderItemId: r.orderItemId ?? null, rating: r.rating, title: r.title ?? null, body: r.body, status: r.status, verifiedPurchase: r.verifiedPurchase, version: r.version, publishedAt: r.publishedAt, createdAt: r.publishedAt, updatedAt: r.publishedAt });
  const summaryBody = (counts) => {
    const { total, mean } = average(counts);
    return { ratingCount: total, reviewCount: total, averageRating: mean, ratingCounts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [String(k), v])) };
  };
  const findSellerRating = (ratingId) => [...sellerRatings.values()].find((r) => r.id === ratingId);

  return {
    'GET /stores/:storeId/rating-summary': ({ params, headers }) => (keyOrBearer(headers) ? { body: envelope({ storeId: params.storeId, ...summaryBody(storeBucket(params.storeId)) }) } : failure(401, 'UNAUTHORIZED', 'A key is required')),
    'GET /products/:productId/rating-summary': ({ params, headers }) => (keyOrBearer(headers) ? { body: envelope({ productId: params.productId, ...summaryBody(productBucket(params.productId)) }) } : failure(401, 'UNAUTHORIZED', 'A key is required')),

    'GET /orders/:orderId/seller-rating': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      if (!order(request.params.orderId)) return failure(404, 'NOT_FOUND', 'Order not found');
      const rating = sellerRatings.get(request.params.orderId);
      return rating ? { body: envelope(ratingBody(rating)) } : failure(404, 'NOT_FOUND', 'The order has no seller rating');
    },
    'POST /orders/:orderId/seller-rating': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const found = order(request.params.orderId);
      if (!found) return failure(404, 'NOT_FOUND', 'Order not found');
      const { overall, deliverySpeed, packaging } = request.body ?? {};
      if (!isScore(overall) || (deliverySpeed != null && !isScore(deliverySpeed)) || (packaging != null && !isScore(packaging))) return failure(400, 'VALIDATION_ERROR', 'overall: must be 1 to 5');
      if (found.buyerStatus !== 'completed') return failure(422, 'UNPROCESSABLE_ENTITY', 'Only a delivered order can be rated');
      if (sellerRatings.has(found.id)) return failure(409, 'DOMAIN_CONFLICT', 'This order already has a seller rating');
      const rating = { id: nextId('sr'), storeId: found.storeId, orderId: found.id, overall, deliverySpeed: deliverySpeed ?? null, packaging: packaging ?? null, status: 'published', version: 1, createdAt: NOW, updatedAt: NOW };
      sellerRatings.set(found.id, rating);
      bump(storeBucket(found.storeId), null, overall);
      return { status: 201, body: envelope(ratingBody(rating)) };
    },
    'PATCH /seller-ratings/:ratingId': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const rating = findSellerRating(request.params.ratingId);
      if (!rating) return failure(404, 'NOT_FOUND', 'Seller rating not found');
      const { version, overall, deliverySpeed, packaging } = request.body ?? {};
      if (rating.status === 'hidden') return failure(409, 'DOMAIN_CONFLICT', 'A hidden seller rating cannot be edited');
      if (version !== rating.version) return failure(409, 'DOMAIN_CONFLICT', 'The seller rating was changed; reload it and try again');
      for (const value of [overall, deliverySpeed, packaging]) if (value != null && !isScore(value)) return failure(400, 'VALIDATION_ERROR', 'score: must be 1 to 5');
      const next = { ...rating, overall: overall ?? rating.overall, deliverySpeed: deliverySpeed ?? rating.deliverySpeed, packaging: packaging ?? rating.packaging };
      if (next.overall === rating.overall && next.deliverySpeed === rating.deliverySpeed && next.packaging === rating.packaging) return failure(400, 'VALIDATION_ERROR', 'The edit changes nothing');
      bump(storeBucket(rating.storeId), rating.overall, next.overall);
      next.version = rating.version + 1;
      sellerRatings.set(rating.orderId, next);
      return { body: envelope(ratingBody(next)) };
    },
    'DELETE /seller-ratings/:ratingId': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const rating = findSellerRating(request.params.ratingId);
      if (!rating) return failure(404, 'NOT_FOUND', 'Seller rating not found');
      sellerRatings.delete(rating.orderId);
      bump(storeBucket(rating.storeId), rating.overall, null);
      return { status: 204, body: null };
    },

    // Built (E16-T26): the caller's active reviews of one order, a plain array; a hidden one shows its status only.
    'GET /me/reviews': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const orderId = request.query.get('orderId');
      if (!orderId || !orderId.trim()) return failure(400, 'VALIDATION_ERROR', 'orderId: must be one of the buyer\'s orders');
      const mine = [...reviews.values()].filter((r) => r.orderId === orderId && r.authorIsCaller && r.status !== 'withdrawn');
      return { body: envelope(mine.map((r) => ({ id: r.id, orderItemId: r.orderItemId, rating: r.rating, title: r.title ?? null, body: r.body, status: r.status, version: r.version }))) };
    },
    'GET /products/:productId/reviews': ({ params, query, headers }) => {
      if (!keyOrBearer(headers)) return failure(401, 'UNAUTHORIZED', 'A key is required');
      const page = Number(query.get('page') ?? '0');
      const limit = Number(query.get('limit') ?? '20');
      const sort = query.get('sort') ?? 'newest';
      if (!Number.isInteger(page) || page < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100 || !['newest', 'oldest', 'highest', 'lowest', 'most_helpful'].includes(sort)) return failure(400, 'VALIDATION_ERROR', 'Invalid review list query');
      const published = [...reviews.values()].filter((r) => r.productId === params.productId && r.status === 'published');
      const order = { newest: (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt), oldest: (a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt), highest: (a, b) => b.rating - a.rating, lowest: (a, b) => a.rating - b.rating, most_helpful: (a, b) => b.helpfulCount - a.helpfulCount }[sort];
      const rows = published.sort(order).slice(page * limit, page * limit + limit).map((r) => ({ id: r.id, productId: r.productId, variantId: r.variantId, rating: r.rating, title: r.title ?? null, body: r.body, verifiedPurchase: r.verifiedPurchase, publishedAt: r.publishedAt, edited: r.version > 1, helpfulCount: r.helpfulCount, storeReply: r.reply ? { body: r.reply.body, repliedAt: r.reply.repliedAt, edited: r.reply.version > 1 } : null }));
      return { body: envelope(rows, { total: published.length, page, limit, cursor: null }) };
    },
    'POST /reviews': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const { orderId, orderItemId, rating, title, body } = request.body ?? {};
      const found = order(orderId);
      const [, variantId] = String(orderItemId ?? '').split(':');
      const line = found?.lines.find((l) => l.variantId === variantId);
      if (!found || !line) return failure(404, 'NOT_FOUND', 'Order line not found');
      const trimmed = typeof body === 'string' ? body.trim() : '';
      if (!isScore(rating) || trimmed.length < 10 || trimmed.length > 2000) return failure(400, 'VALIDATION_ERROR', 'body: must be 10 to 2000 characters');
      if (found.buyerStatus !== 'completed') return failure(422, 'UNPROCESSABLE_ENTITY', 'Only a delivered order line can be reviewed');
      if ([...reviews.values()].some((r) => r.orderItemId === orderItemId && r.status !== 'withdrawn')) return failure(409, 'DOMAIN_CONFLICT', 'This order line already has a review');
      const productId = `prod_of_${variantId}`;
      const review = { id: nextId('rv'), storeId: found.storeId, productId, variantId, orderId, orderItemId, rating, title: typeof title === 'string' && title.trim() ? title.trim() : null, body: trimmed, status: 'published', verifiedPurchase: true, version: 1, publishedAt: NOW, helpfulCount: 0, reply: null, authorIsCaller: true };
      reviews.set(review.id, review);
      bump(productBucket(productId), null, rating);
      return { status: 201, body: envelope(reviewBody(review)) };
    },
    'PATCH /reviews/:reviewId': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const review = reviews.get(request.params.reviewId);
      if (!review || review.status === 'withdrawn') return failure(404, 'NOT_FOUND', 'Review not found');
      if (!review.authorIsCaller) return failure(403, 'FORBIDDEN', 'The review does not belong to this customer');
      const { version, rating, title, body } = request.body ?? {};
      if (review.status === 'hidden') return failure(409, 'DOMAIN_CONFLICT', 'A hidden review cannot be edited');
      if (version !== review.version) return failure(409, 'DOMAIN_CONFLICT', 'The review was changed; reload it and try again');
      const next = { ...review, rating: rating ?? review.rating, title: title === undefined ? review.title : title.trim() || null, body: body === undefined ? review.body : body.trim() };
      if (!isScore(next.rating) || next.body.length < 10 || next.body.length > 2000) return failure(400, 'VALIDATION_ERROR', 'body: must be 10 to 2000 characters');
      if (next.rating === review.rating && next.title === review.title && next.body === review.body) return failure(400, 'VALIDATION_ERROR', 'The edit changes nothing');
      bump(productBucket(review.productId), review.rating, next.rating);
      next.version = review.version + 1;
      reviews.set(review.id, next);
      return { body: envelope(reviewBody(next)) };
    },
    'DELETE /reviews/:reviewId': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const review = reviews.get(request.params.reviewId);
      if (!review || review.status === 'withdrawn') return failure(404, 'NOT_FOUND', 'Review not found');
      if (!review.authorIsCaller) return failure(403, 'FORBIDDEN', 'The review does not belong to this customer');
      reviews.set(review.id, { ...review, status: 'withdrawn' });
      bump(productBucket(review.productId), review.rating, null);
      return { status: 204, body: null };
    },
    'PUT /reviews/:reviewId/helpful-vote': (request) => voteRoute(request, true),
    'DELETE /reviews/:reviewId/helpful-vote': (request) => voteRoute(request, false),
    'POST /reviews/:reviewId/reports': (request) => {
      const refused = needSession(request);
      if (refused) return refused;
      const review = reviews.get(request.params.reviewId);
      if (!review || review.status !== 'published') return failure(404, 'NOT_FOUND', 'Review not found');
      const { reasonCode, note } = request.body ?? {};
      if (!['spam', 'offensive', 'off_topic', 'personal_data', 'other'].includes(reasonCode)) return failure(400, 'VALIDATION_ERROR', 'reasonCode: must be one of spam, offensive, off_topic, personal_data, other');
      if (typeof note === 'string' && note.length > 500) return failure(400, 'VALIDATION_ERROR', 'note must be at most 500 characters');
      if (reports.has(review.id)) return failure(409, 'DOMAIN_CONFLICT', 'You have already reported this review');
      reports.add(review.id);
      return { status: 201, body: envelope({ id: nextId('rp'), reviewId: review.id, reasonCode, status: 'open', createdAt: NOW }) };
    },
  };

  function voteRoute(request, voted) {
    const refused = needSession(request);
    if (refused) return refused;
    const review = reviews.get(request.params.reviewId);
    if (!review || review.status !== 'published') return failure(404, 'NOT_FOUND', 'Review not found');
    if (voted && review.authorIsCaller) return failure(403, 'FORBIDDEN', 'You cannot mark your own review as helpful');
    const has = votes.has(review.id);
    if (voted && !has) { votes.add(review.id); review.helpfulCount += 1; }
    if (!voted && has) { votes.delete(review.id); review.helpfulCount -= 1; }
    return { body: envelope({ reviewId: review.id, helpfulCount: review.helpfulCount, voted }) };
  }
}
