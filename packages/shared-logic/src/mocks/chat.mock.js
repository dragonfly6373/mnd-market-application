// Order-chat routes for development and tests, following the BUILT backend contract (E21-T02; backend ADR-084; R39 answer
// `MARKET-REQ-2026-12-03-buyer-seller-chat.ANSWER.md`; E08-T06). Fictional data only. Messages are listed newest first; an
// open sends `201` when the conversation is created and `200` when it existed; refusals carry the additive `errors[0].reason`.
// The mock stall answers the first message of a conversation once, so a seller message exists to report.
// `order_mock_purged` is an order closed over 90 days ago (`404 conversationExpired`); `order_mock_chat_closed` is a closed
// order (`409 orderClosed` on send); a conversation takes 20 messages, the 21st is `429 rateLimited`.

const envelope = (data, meta = null) => ({ data, meta, errors: [] });
const failure = (status, code, message, reason = null) => ({ status, body: { data: null, meta: null, errors: [{ code, message, ...(reason ? { reason } : {}) }] } });
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const signedIn = (headers) => (bearer(headers) ? null : failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required'));
const REASONS = ['spam', 'abuse', 'scam', 'other'];
export const MOCK_CHAT_PURGED_ORDER = 'order_mock_purged';
export const MOCK_CHAT_CLOSED_ORDER = 'order_mock_chat_closed';
export const MOCK_CHAT_RATE_LIMIT = 20;
export const MOCK_SELLER_REPLY = 'Cảm ơn bạn, quán đã nhận được tin nhắn.';

export function chatRoutes({ now = () => new Date('2026-12-03T12:00:00Z') } = {}) {
  let sequence = 0;
  /** conversation ID → { id, orderId, createdAt, messages: [] (oldest first) } */
  const conversations = new Map();
  /** `<conversationId>/<messageId>` → the first report, so a repeat returns it. */
  const reports = new Map();
  const next = (prefix) => `${prefix}_mock_${(sequence += 1)}`;
  const view = (c) => ({ id: c.id, orderId: c.orderId, storeId: 'st_mock_open', createdAt: c.createdAt, lastMessageAt: c.messages.at(-1)?.createdAt ?? null });
  return {
    'GET /me/conversations': ({ headers }) => signedIn(headers) ?? { body: envelope([...conversations.values()].map(view)) },
    'POST /me/orders/:orderId/conversation': ({ headers, params }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      if (params.orderId === MOCK_CHAT_PURGED_ORDER) return failure(404, 'NOT_FOUND', 'The conversation expired', 'conversationExpired');
      let conversation = [...conversations.values()].find((c) => c.orderId === params.orderId);
      const created = !conversation;
      if (!conversation) {
        conversation = { id: next('conv'), orderId: params.orderId, createdAt: now().toISOString(), messages: [] };
        conversations.set(conversation.id, conversation);
      }
      return { status: created ? 201 : 200, body: envelope(view(conversation)) };
    },
    'GET /me/conversations/:id/messages': ({ headers, params, query }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const conversation = conversations.get(params.id);
      if (!conversation) return failure(404, 'NOT_FOUND', 'Conversation was not found', 'conversationNotFound');
      // Newest first; `cursor` is the offset of the next older page (opaque to the client), `limit` 1-100 (default 30).
      const newest = [...conversation.messages].reverse();
      const limit = Math.min(100, Math.max(1, Number.parseInt(query?.get('limit') ?? '30', 10) || 30));
      const start = /^o\d+$/.test(query?.get('cursor') ?? '') ? Number.parseInt(query.get('cursor').slice(1), 10) : 0;
      const end = start + limit;
      return { body: envelope(newest.slice(start, end), { cursor: end < newest.length ? `o${end}` : null }) };
    },
    'POST /me/conversations/:id/messages': ({ headers, params, body }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const conversation = conversations.get(params.id);
      if (!conversation) return failure(404, 'NOT_FOUND', 'Conversation was not found', 'conversationNotFound');
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      if (text === '' || text.length > 1000) return failure(400, 'VALIDATION_ERROR', 'text: must be 1 to 1000 characters', 'invalidText');
      if (conversation.orderId === MOCK_CHAT_CLOSED_ORDER) return failure(409, 'CONFLICT', 'The order is closed', 'orderClosed');
      if (conversation.messages.length >= MOCK_CHAT_RATE_LIMIT) return failure(429, 'RATE_LIMITED', 'Too many messages', 'rateLimited');
      const message = { id: next('msg'), sender: 'buyer', text, createdAt: now().toISOString() };
      conversation.messages.push(message);
      if (conversation.messages.length === 1) conversation.messages.push({ id: next('msg'), sender: 'seller', text: MOCK_SELLER_REPLY, createdAt: now().toISOString() });
      return { status: 201, body: envelope(message) };
    },
    'POST /me/conversations/:id/messages/:messageId/report': ({ headers, params, body }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const message = conversations.get(params.id)?.messages.find((m) => m.id === params.messageId);
      if (!message) return failure(404, 'NOT_FOUND', 'Message was not found', 'messageNotFound');
      if (message.sender !== 'seller') return failure(409, 'CONFLICT', 'Only a message of the stall can be reported', 'ownMessage');
      if (!REASONS.includes(body?.reason) || (typeof body.note === 'string' && body.note.length > 200)) return failure(400, 'VALIDATION_ERROR', 'reason: must be spam, abuse, scam or other');
      const key = `${params.id}/${params.messageId}`;
      if (!reports.has(key)) reports.set(key, { id: next('rep'), messageId: params.messageId, reason: body.reason, status: 'open', createdAt: now().toISOString() });
      return { status: 201, body: envelope(reports.get(key)) };
    },
  };
}
