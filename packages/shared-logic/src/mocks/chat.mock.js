// PROVISIONAL order-chat routes for development and tests (E08-T04; ADR-025 D6; R39). Backend ADR-084 is approved but its
// buyer routes (E21-T02) are not committed yet; the shapes are our R39 request plus the ADR's choices A2, A5 and A6, each an
// ASSUMPTION until the backend documents them (see `chat/chat.js`). Fictional data only. The mock stall answers the first
// message of a conversation once, so a seller message exists to report. `order_mock_purged` is an order past its purge window.

const envelope = (data) => ({ data, meta: null, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const signedIn = (headers) => (bearer(headers) ? null : failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required'));
const REASONS = ['spam', 'abuse', 'scam', 'other'];
export const MOCK_CHAT_PURGED_ORDER = 'order_mock_purged';
export const MOCK_SELLER_REPLY = 'Cảm ơn bạn, quán đã nhận được tin nhắn.';

export function chatRoutes({ now = () => new Date('2026-12-03T12:00:00Z') } = {}) {
  let sequence = 0;
  /** conversation ID → { id, orderId, messages: [] } */
  const conversations = new Map();
  const reports = new Set();
  const next = (prefix) => `${prefix}_mock_${(sequence += 1)}`;
  return {
    'GET /me/conversations': ({ headers }) => signedIn(headers) ?? { body: envelope([...conversations.values()].map(({ id, orderId }) => ({ id, orderId, purgeAt: null }))) },
    'POST /me/orders/:orderId/conversation': ({ headers, params }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      if (params.orderId === MOCK_CHAT_PURGED_ORDER) return failure(404, 'NOT_FOUND', 'Order was not found');
      let conversation = [...conversations.values()].find((c) => c.orderId === params.orderId);
      if (!conversation) {
        conversation = { id: next('conv'), orderId: params.orderId, messages: [] };
        conversations.set(conversation.id, conversation);
      }
      return { status: 201, body: envelope({ id: conversation.id, orderId: conversation.orderId, purgeAt: null }) };
    },
    'GET /me/conversations/:id/messages': ({ headers, params }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const conversation = conversations.get(params.id);
      return conversation ? { body: envelope(conversation.messages) } : failure(404, 'NOT_FOUND', 'Conversation was not found');
    },
    'POST /me/conversations/:id/messages': ({ headers, params, body }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const conversation = conversations.get(params.id);
      if (!conversation) return failure(404, 'NOT_FOUND', 'Conversation was not found');
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      if (text === '' || text.length > 1000) return failure(400, 'VALIDATION_ERROR', 'text: must be 1 to 1000 characters');
      const message = { id: next('msg'), sender: 'buyer', text, createdAt: now().toISOString() };
      conversation.messages.push(message);
      if (conversation.messages.length === 1) conversation.messages.push({ id: next('msg'), sender: 'seller', text: MOCK_SELLER_REPLY, createdAt: now().toISOString() });
      return { status: 201, body: envelope(message) };
    },
    'POST /me/conversations/:id/messages/:messageId/report': ({ headers, params, body }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const message = conversations.get(params.id)?.messages.find((m) => m.id === params.messageId);
      if (!message) return failure(404, 'NOT_FOUND', 'Message was not found');
      if (message.sender !== 'seller') return failure(422, 'UNPROCESSABLE', 'Only a message of the stall can be reported');
      if (!REASONS.includes(body?.reason) || (typeof body.note === 'string' && body.note.length > 200)) return failure(400, 'VALIDATION_ERROR', 'reason: must be spam, abuse, scam or other');
      reports.add(`${params.id}/${params.messageId}`);
      return { body: envelope({ reported: true }) };
    },
  };
}
