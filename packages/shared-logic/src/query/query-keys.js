// One key factory per domain (`cluster`, `listing`, `stall`, `cart`, `order`; Storefront SAD §5.2).
// Invalidate `lists()` after a create or delete, `detail(id)` and `lists()` after an update, and
// `all` when a change affects the whole domain.

export function createQueryKeys(domain) {
  if (typeof domain !== 'string' || domain === '') throw new TypeError('domain must be a non-empty string');
  const all = Object.freeze([domain]);
  return Object.freeze({
    all,
    lists: () => [domain, 'list'],
    list: (params = {}) => [domain, 'list', params],
    details: () => [domain, 'detail'],
    detail: (id) => [domain, 'detail', id],
  });
}
