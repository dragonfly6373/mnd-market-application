/** @vitest-environment node */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// The order-notification worker (E02-T12) is a classic script; it is run here against a fake worker scope.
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
  it('shows the event, the display ID and the order path, nothing else from the payload', async () => {
    const { self, handlers } = load();
    await push(handlers, { event: 'out_for_delivery', displayId: '1007', path: '/orders/ord_1', phone: '0901234567' });
    const [title, options] = self.registration.showNotification.mock.calls[0];
    expect(title).toBe('MND Market');
    expect(options.body).toBe('Đơn hàng #1007 đang được giao đến bạn.');
    expect(options.data).toEqual({ path: '/orders/ord_1' });
    expect(JSON.stringify(options)).not.toContain('0901234567');
  });

  it('shows a generic notification for an unreadable or empty payload', async () => {
    const { self, handlers } = load();
    await push(handlers, new Error('bad json'));
    await push(handlers, undefined);
    expect(self.registration.showNotification.mock.calls.map((c) => c[1].body)).toEqual(['Đơn hàng của bạn có cập nhật mới.', 'Đơn hàng của bạn có cập nhật mới.']);
  });

  it('opens only an order screen of this app, else the order list', async () => {
    const { self, handlers } = load();
    for (const path of ['https://evil.example/orders/1', '//evil.example', '/orders/../x', '/cart']) await push(handlers, { event: 'delivered', path });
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
