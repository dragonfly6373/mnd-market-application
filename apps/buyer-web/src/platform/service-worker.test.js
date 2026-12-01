/** @vitest-environment node */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// The order-notification worker (E02-T12, payload aligned by E02-T35) is a classic script; it is run here against a fake worker scope.
const source = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');

function load({ windows = [] } = {}) {
  const handlers = {};
  const self = {
    location: { origin: 'https://market.example.test' },
    registration: { showNotification: vi.fn(async () => {}) },
    clients: { matchAll: vi.fn(async () => windows), openWindow: vi.fn(async () => {}) },
    addEventListener: (name, fn) => (handlers[name] = fn),
  };
  new Function('self', source)(self);
  return { self, handlers };
}
const push = (handlers, data) => {
  let waited;
  handlers.push({ data: data === undefined ? null : { json: () => (data instanceof Error ? (() => { throw data; })() : data) }, waitUntil: (p) => (waited = p) });
  return waited;
};

describe('service worker (E02-T12)', () => {
  const built = (data) => ({ title: { vi: 'Đơn hàng đang được giao', en: 'Order on its way' }, body: { vi: 'Người bán đang giao đơn hàng cho bạn.', en: 'The seller is delivering your order.' }, data: { event: 'out_for_delivery', displayId: '1007', buyerStatus: 'on_the_way', path: '/orders/ord_1', ...data } });

  it('shows the built payload: the Vietnamese text, the display ID and the order path, nothing else', async () => {
    const { self, handlers } = load();
    await push(handlers, { ...built({ phone: '0901234567' }), phone: '0901234567' });
    const [title, options] = self.registration.showNotification.mock.calls[0];
    expect(title).toBe('Đơn hàng đang được giao');
    expect(options.body).toBe('Người bán đang giao đơn hàng cho bạn. Mã đơn #1007.');
    expect(options.data).toEqual({ path: '/orders/ord_1' });
    expect(JSON.stringify(options)).not.toContain('0901234567');
  });

  it('shows a generic notification for an unreadable or empty payload', async () => {
    const { self, handlers } = load();
    await push(handlers, new Error('bad json'));
    await push(handlers, undefined);
    expect(self.registration.showNotification.mock.calls.map((c) => c[1].body)).toEqual(['Đơn hàng của bạn có cập nhật mới.', 'Đơn hàng của bạn có cập nhật mới.']);
    // The pre-R22 flat shape is not read any more: only `data` carries the order.
    await push(handlers, { event: 'delivered', displayId: '1', path: '/orders/ord_1' });
    expect(self.registration.showNotification.mock.calls[2][1]).toMatchObject({ body: 'Đơn hàng của bạn có cập nhật mới.', data: { path: '/orders' } });
  });

  it('opens only an order screen of this app, else the order list', async () => {
    const { self, handlers } = load();
    for (const path of ['https://evil.example/orders/1', '//evil.example', '/orders/../x', '/cart']) await push(handlers, built({ event: 'delivered', path }));
    expect(self.registration.showNotification.mock.calls.map((c) => c[1].data.path)).toEqual(['/orders', '/orders', '/orders', '/orders']);
  });

  it('a tap focuses an open window and navigates it, else opens one', async () => {
    const focused = { url: 'https://market.example.test/', focus: vi.fn(async () => ({ navigate: vi.fn(async () => {}) })) };
    const { handlers, self } = load({ windows: [focused] });
    let waited;
    handlers.notificationclick({ notification: { close: vi.fn(), data: { path: '/orders/ord_9' } }, waitUntil: (p) => (waited = p) });
    await waited;
    expect(focused.focus).toHaveBeenCalled();
    const none = load();
    handlers.notificationclick = none.handlers.notificationclick;
    none.handlers.notificationclick({ notification: { close: vi.fn(), data: { path: '/orders/ord_9' } }, waitUntil: (p) => (waited = p) });
    await waited;
    expect(none.self.clients.openWindow).toHaveBeenCalledWith('https://market.example.test/orders/ord_9');
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });
});
