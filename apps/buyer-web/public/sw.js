// Web Push of orders and bookings (ADR-003 D7; backend ADR-050 D6, ADR-082 D8; ADR-025 D1). A plain classic worker: it is served
// as-is from the site root, so its scope is the whole app. It only shows a notification and opens an order screen, or the
// bookings list for a booking message, on a tap.
// The payload is the built one (backend ADR-050 D6; E15-T08, E08-T16; our R22): fixed text per locale and the
// allow-listed data, no personal data: `{ title: { vi, en }, body: { vi, en }, data: { event, displayId, buyerStatus, path } }`.
// The Vietnamese text is shown, with the order's display ID. Everything is read defensively: a payload that cannot
// be read still shows a generic notification. Nothing is cached, and nothing is logged.

const TITLE = 'MND Market';
// Only an order screen or the bookings list of this app may open; anything else falls back to the order list.
const ORDER_PATH = /^\/orders\/[A-Za-z0-9_-]{1,64}$/;
const BOOKINGS_PATH = '/bookings';
const safePath = (value) => (ORDER_PATH.test(value) || value === '/orders' || value === BOOKINGS_PATH ? value : '/orders');

const text = (value) => (typeof value === 'string' ? value.trim() : '');

const GENERIC_BODY = 'Đơn hàng của bạn có cập nhật mới.';
const GENERIC_BOOKING_BODY = 'Lịch đặt của bạn có cập nhật mới.';
// A booking message (reminder, a place opened) tags by its event so the two never replace each other.
const BOOKING_EVENT = /^booking_[a-z_]{1,40}$/;

function describe(payload) {
  const data = payload?.data;
  const title = text(payload?.title?.vi).slice(0, 80) || TITLE;
  const displayId = text(data?.displayId).slice(0, 24);
  const path = safePath(text(data?.path));
  const generic = path === BOOKINGS_PATH ? GENERIC_BOOKING_BODY : GENERIC_BODY;
  const body = (text(payload?.body?.vi).slice(0, 200) || generic) + (displayId && path !== BOOKINGS_PATH ? ` Mã đơn #${displayId}.` : '');
  const event = text(data?.event);
  return { title, options: { body, tag: path === BOOKINGS_PATH && BOOKING_EVENT.test(event) ? event : path, data: { path } } };
}

self.addEventListener('push', (event) => {
  let payload;
  try {
    payload = event.data ? event.data.json() : null;
  } catch {
    payload = null;
  }
  const { title, options } = describe(payload);
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = safePath(text(event.notification.data?.path));
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      return open ? open.focus().then((client) => client.navigate(target)) : self.clients.openWindow(target);
    }),
  );
});
