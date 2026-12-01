// Order-status Web Push (ADR-003 D7; backend ADR-050 D6). A plain classic worker: it is served as-is from the site
// root, so its scope is the whole app. It only shows a notification and opens an order screen on a tap.
// The payload carries no personal data: `{ event, displayId, buyerStatus, path }`; the keys are PROVISIONAL (our
// R22), so everything is read defensively and a payload that cannot be read still shows a generic notification.
// Nothing is cached, and nothing is logged.

const TITLE = 'MND Market';
const EVENT_TEXT = {
  payment_confirmed: 'đã được xác nhận thanh toán',
  out_for_delivery: 'đang được giao đến bạn',
  ready_for_pickup: 'đã sẵn sàng để bạn đến lấy',
  delivered: 'đã hoàn tất',
  canceled: 'đã bị hủy',
};
// Only an order screen of this app may open; anything else falls back to the order list.
const ORDER_PATH = /^\/orders\/[A-Za-z0-9_-]{1,64}$/;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

function describe(payload) {
  const displayId = text(payload?.displayId).slice(0, 24);
  const subject = displayId ? `Đơn hàng #${displayId}` : 'Đơn hàng của bạn';
  const body = Object.hasOwn(EVENT_TEXT, payload?.event ?? '') ? `${subject} ${EVENT_TEXT[payload.event]}.` : `${subject} có cập nhật mới.`;
  const path = ORDER_PATH.test(text(payload?.path)) ? text(payload.path) : '/orders';
  return { title: TITLE, options: { body, tag: path, data: { path } } };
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
  const path = ORDER_PATH.test(event.notification.data?.path ?? '') || event.notification.data?.path === '/orders' ? event.notification.data.path : '/orders';
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      return open ? open.focus().then((client) => client.navigate(target)) : self.clients.openWindow(target);
    }),
  );
});
