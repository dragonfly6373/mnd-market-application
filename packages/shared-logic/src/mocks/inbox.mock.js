// Buyer inbox routes for development and tests (E08-T05; ADR-025 D7). BUILT on the backend (backend ADR-085, E21-T01):
// `GET /me/notifications?cursor&limit` → items `{ id, event, title: { vi, en }, body: { vi, en }, data: { path },
// createdAt, readAt | null }` newest first, `meta { total, page, limit, cursor, unreadCount }`; `POST
// /me/notifications/{id}/read` → the item; `POST /me/notifications/read-all` → `{ updated }`. A signed-in buyer only
// (`401`, and `403` for a key alone). Fictional data only; the text is the backend's fixed, personal-data-free text.

const envelope = (data, meta = null) => ({ data, meta, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const bearer = (headers) => /^Bearer \S+$/.test(headers.get('Authorization') ?? '');
const signedIn = (headers) => (bearer(headers) ? null : failure(headers.get('X-API-Key') ? 403 : 401, 'FORBIDDEN', 'A signed-in buyer is required'));

const TEXTS = [
  ['delivered', 'Đơn hàng đã giao', 'Đơn hàng của bạn đã được giao.', '/orders'],
  ['payment_reminder', 'Đơn hàng đang chờ thanh toán', 'Bạn có đơn hàng chưa thanh toán.', '/orders'],
  ['booking_reminder', 'Sắp đến giờ đặt của bạn', 'Lịch đặt của bạn sắp bắt đầu.', '/bookings'],
  ['survey_reminder', 'Khảo sát sắp hết hạn', 'Bạn có khảo sát sắp hết hạn.', '/surveys'],
];

/** @param {{ count?: number, now?: Date }} [options] how many messages are seeded (every third is read) */
export function inboxRoutes({ count = 25, now = new Date('2026-12-03T12:00:00Z') } = {}) {
  const items = Array.from({ length: count }, (_, i) => {
    const [event, title, body, path] = TEXTS[i % TEXTS.length];
    return {
      id: `inb_mock_${i + 1}`,
      event,
      title: { vi: title, en: title },
      body: { vi: body, en: body },
      data: { path },
      createdAt: new Date(now.getTime() - i * 3600 * 1000).toISOString(),
      readAt: i % 3 === 2 ? new Date(now.getTime() - i * 3600 * 1000 + 60000).toISOString() : null,
    };
  });
  const unread = () => items.filter((item) => item.readAt === null).length;
  return {
    'GET /me/notifications': ({ headers, query }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const limit = Math.min(50, Math.max(1, Number(query.get('limit')) || 20));
      const start = Number(query.get('cursor')) || 0;
      const page = items.slice(start, start + limit);
      const next = start + limit < items.length ? String(start + limit) : null;
      return { body: envelope(page, { total: page.length, page: 0, limit, ...(next ? { cursor: next } : {}), unreadCount: unread() }) };
    },
    'POST /me/notifications/read-all': ({ headers }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const unreadItems = items.filter((item) => item.readAt === null);
      for (const item of unreadItems) item.readAt = now.toISOString();
      return { body: envelope({ updated: unreadItems.length }) };
    },
    'POST /me/notifications/:id/read': ({ headers, params }) => {
      const denied = signedIn(headers);
      if (denied) return denied;
      const item = items.find((i) => i.id === params.id);
      if (!item) return failure(404, 'NOT_FOUND', 'Notification was not found');
      item.readAt ??= now.toISOString();
      return { body: envelope(item) };
    },
  };
}
