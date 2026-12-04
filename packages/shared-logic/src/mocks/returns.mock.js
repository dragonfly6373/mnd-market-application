// Order-return routes for development and tests, following the BUILT backend contract (store run 33, `OrderReturnController`;
// ADR-029 D8). Fictional data only. IAM session only (an API key alone is `403`); an unknown order or return is `404`.
// - `POST /me/orders/:orderId/returns` `{ lines: [{ lineItemId, quantity, reasonId?, note? }] }` → `200` with the return view
//   (`requested`); `409` when the order is not completed (`returnNotDelivered`), its window closed (`returnWindowClosed`) or more units than
//   are left are asked (`returnQuantityExceeded`); `400` for no lines, a repeated line or a non-whole quantity.
// - `GET /me/orders/:orderId/returns` → the order's returns, oldest first.
// - `POST /me/returns/:returnId/cancel` → the view; `409 returnAlreadyInspected` once something was inspected; a repeat is a no-op.
// The additive `errors[0].reason` on these refusals carries the final codes of store-api cd0bc301 (note `2026-12-04-order-returns-routes.md`).
// Seeded (all completed past orders of the order mock): `order_mock_past_1` (2 units) and `order_mock_past_3` (1 unit) can be
// returned; `MOCK_RETURN_CLOSED_ORDER` is past the 7-day window; `MOCK_RETURN_INSPECTED_ORDER` has a fully received return
// (refunded) and `MOCK_RETURN_PARTIAL_ORDER` a partly received one (so its cancel is refused). Orders from checkout are
// not completed, so their request is `409 returnNotDelivered`.

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message, reason = null) => ({ status, body: { data: null, meta: null, errors: [{ code, message, ...(reason ? { reason } : {}) }] } });
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const signedIn = (headers) => (bearer(headers) ? null : failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required'));

export const MOCK_RETURN_CLOSED_ORDER = 'order_mock_past_9';
export const MOCK_RETURN_INSPECTED_ORDER = 'order_mock_past_8';
export const MOCK_RETURN_PARTIAL_ORDER = 'order_mock_past_16';

/** @param {{ book: { orders: Map<string, object> }, now?: () => Date }} options */
export function returnRoutes({ book, now = () => new Date('2026-12-03T12:00:00Z') }) {
  let sequence = 0;
  let display = 300;
  /** return ID → view; insertion order is the request order. */
  const returns = new Map();
  const lineIdOf = (order, line) => `${order.id}:${line.variantId}`;
  const add = (order, { status, quantity, received = 0, damaged = 0, refundAmount = 0, at, reasonId = null }) => {
    sequence += 1;
    display += 1;
    const line = order.lines[0];
    const view = {
      id: `ret_mock_${sequence}`,
      orderId: order.id,
      displayId: display,
      status,
      refundAmount,
      requestedAt: at ?? now().toISOString(),
      receivedAt: status === 'received' ? now().toISOString() : null,
      items: [{ id: `retitem_mock_${sequence}`, lineItemId: lineIdOf(order, line), quantity, receivedQuantity: received, damagedQuantity: damaged, reasonId }],
    };
    returns.set(view.id, view);
    return view;
  };
  const seed = (orderId, input) => {
    const order = book.orders.get(orderId);
    if (order) add(order, { ...input, at: '2026-12-01T03:00:00Z' });
  };
  seed(MOCK_RETURN_INSPECTED_ORDER, { status: 'received', quantity: 1, received: 1, refundAmount: 45000 });
  seed(MOCK_RETURN_PARTIAL_ORDER, { status: 'partially_received', quantity: 2, received: 1, damaged: 0, refundAmount: 30000, reasonId: 'retrsn_damaged' });
  const find = ({ params, headers }) => {
    const denied = signedIn(headers);
    if (denied) return { error: denied };
    const order = book.orders.get(params.orderId);
    return order ? { order } : { error: failure(404, 'NOT_FOUND', 'Order not found') };
  };
  return {
    'POST /me/orders/:orderId/returns': (request) => {
      const { order, error } = find(request);
      if (error) return error;
      const lines = request.body?.lines;
      if (!Array.isArray(lines) || lines.length === 0 || lines.length > 100) return failure(400, 'VALIDATION_ERROR', 'lines: must contain 1 to 100 lines', 'returnNoLines');
      if (order.buyerStatus !== 'completed') return failure(409, 'DOMAIN_CONFLICT', 'The order has not been fulfilled', 'returnNotDelivered');
      if (order.id === MOCK_RETURN_CLOSED_ORDER) return failure(409, 'DOMAIN_CONFLICT', 'The 7-day return window has closed', 'returnWindowClosed');
      const taken = new Map();
      for (const r of returns.values()) {
        if (r.orderId !== order.id || r.status === 'canceled') continue;
        for (const item of r.items) taken.set(item.lineItemId, (taken.get(item.lineItemId) ?? 0) + item.quantity);
      }
      const seen = new Set();
      const items = [];
      for (const line of lines) {
        const target = order.lines.find((l) => lineIdOf(order, l) === line?.lineItemId);
        if (!line?.lineItemId || seen.has(line.lineItemId)) return failure(400, 'VALIDATION_ERROR', 'Each line must name a distinct order line', 'returnLineInvalid');
        seen.add(line.lineItemId);
        if (!Number.isInteger(line.quantity) || line.quantity < 1) return failure(400, 'VALIDATION_ERROR', 'quantity: must be a whole number', 'returnQuantityInvalid');
        if (!target) return failure(404, 'NOT_FOUND', 'Order line not found');
        if (line.quantity > target.quantity - (taken.get(line.lineItemId) ?? 0)) return failure(409, 'DOMAIN_CONFLICT', 'More units than were delivered and not yet returned', 'returnQuantityExceeded');
        items.push({ lineItemId: line.lineItemId, quantity: line.quantity, reasonId: line.reasonId ?? null });
      }
      sequence += 1;
      display += 1;
      const view = {
        id: `ret_mock_${sequence}`,
        orderId: order.id,
        displayId: display,
        status: 'requested',
        refundAmount: 0,
        requestedAt: now().toISOString(),
        receivedAt: null,
        items: items.map((item, index) => ({ id: `retitem_mock_${sequence}_${index}`, lineItemId: item.lineItemId, quantity: item.quantity, receivedQuantity: 0, damagedQuantity: 0, reasonId: item.reasonId })),
      };
      returns.set(view.id, view);
      return { body: envelope(view) };
    },
    'GET /me/orders/:orderId/returns': (request) => {
      const { order, error } = find(request);
      return error ?? { body: envelope([...returns.values()].filter((r) => r.orderId === order.id)) };
    },
    'POST /me/returns/:returnId/cancel': ({ headers, params }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const view = returns.get(params.returnId);
      if (!view) return failure(404, 'NOT_FOUND', 'Return not found');
      if (view.status === 'canceled') return { body: envelope(view) };
      if (view.status !== 'requested') return failure(409, 'DOMAIN_CONFLICT', 'The return was already inspected', 'returnAlreadyInspected');
      view.status = 'canceled';
      return { body: envelope(view) };
    },
  };
}
