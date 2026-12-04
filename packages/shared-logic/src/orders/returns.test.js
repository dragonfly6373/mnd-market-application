// @vitest-environment jsdom
import { ErrorKind } from '@mnd-market/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientProvider, createStorefrontApiClient } from '../api/storefront-api.js';
import { MOCK_RETURN_CLOSED_ORDER, MOCK_RETURN_INSPECTED_ORDER, MOCK_RETURN_PARTIAL_ORDER, createStorefrontMockFetch } from '../mocks/index.js';
import { createQueryClient } from '../query/query-client.js';
import { useSessionStore } from '../stores/session-store.js';
import { RETURN_REASONS, cancelReturn, canRequestReturn, fetchOrderReturns, requestReturn, returnProblem, returnReasonLabel, returnStatusLabel, returnableLines, returnWindow, toReturn, useOrderReturns, useReturnWindow } from './returns.js';

// ADR-029 against the return mock (built routes of store run 33).
const client = () => createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: createStorefrontMockFetch() });
const wrapperFor = (api) => {
  const queryClient = createQueryClient({ queries: { retryDelay: 0 } });
  return ({ children }) => createElement(QueryClientProvider, { client: queryClient }, createElement(ApiClientProvider, { client: api }, children));
};
const signIn = () => useSessionStore.getState().signIn('id-token-1');
const refusal = async (promise) => promise.then(() => null, (error) => error);

beforeEach(() => {
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('readers', () => {
  it('keeps a return with whole quantities and a refund, and never reads the free note', () => {
    const view = toReturn({ id: 'r1', orderId: 'o1', displayId: 301, status: 'partially_received', refundAmount: '30000.00', requestedAt: '2026-12-01T03:00:00Z', receivedAt: null, items: [{ id: 'i1', lineItemId: 'l1', quantity: 2, receivedQuantity: 1, damagedQuantity: 0, note: 'secret' }, { lineItemId: '', quantity: 1 }, { lineItemId: 'l2', quantity: 0 }] });
    expect(view).toEqual({ id: 'r1', orderId: 'o1', displayId: '301', status: 'partially_received', refundAmount: 30000, requestedAt: '2026-12-01T03:00:00Z', receivedAt: null, items: [{ id: 'i1', lineItemId: 'l1', quantity: 2, receivedQuantity: 1, damagedQuantity: 0, reasonId: null }] });
    expect(toReturn({ status: 'requested' })).toBeNull();
    expect(toReturn({ id: 'r2', refundAmount: -5 }).refundAmount).toBe(0);
  });

  it('words the five known reasons, and shows no unknown id', () => {
    expect(RETURN_REASONS.map((r) => returnReasonLabel(r.id))).toEqual(['Hàng bị hư hỏng', 'Chưa nhận được hàng', 'Giao sai hàng', 'Không đúng mô tả', 'Lý do khác']);
    expect(returnReasonLabel('retrsn_made_up')).toBeNull();
    expect(returnReasonLabel(null)).toBeNull();
  });

  it('sends a blank reason and note as nothing, and a reason and note as given', async () => {
    signIn();
    const calls = [];
    const api = { post: async (path, body) => { calls.push(body); return { data: null }; } };
    await requestReturn(api, 'o1', { lines: [{ lineItemId: 'a', quantity: 1, reasonId: '', note: '   ' }, { lineItemId: 'b', quantity: 2, reasonId: 'retrsn_other', note: ' x ' }] });
    expect(calls[0].lines).toEqual([{ lineItemId: 'a', quantity: 1 }, { lineItemId: 'b', quantity: 2, reasonId: 'retrsn_other', note: 'x' }]);
  });

  it('words every status, and an unknown one neutrally', () => {
    expect(['requested', 'partially_received', 'received', 'canceled'].map(returnStatusLabel)).toEqual(['Đã gửi yêu cầu', 'Đã nhận một phần', 'Đã nhận hàng trả', 'Đã hủy']);
    expect(returnStatusLabel('mystery')).toBe('Đang xử lý');
  });

  it('works out the lines that can still come back, ignoring canceled returns', () => {
    const order = { lines: [{ id: 'a', title: 'Cơm', quantity: 3, variantTitle: null }, { id: 'b', title: 'Trà', quantity: 1 }, { id: null, title: 'Khác', quantity: 2 }] };
    const returns = [{ status: 'requested', items: [{ lineItemId: 'a', quantity: 2 }] }, { status: 'canceled', items: [{ lineItemId: 'b', quantity: 1 }] }, { status: 'received', items: [{ lineItemId: 'a', quantity: 1 }] }];
    expect(returnableLines(order, returns)).toEqual([{ lineItemId: 'b', title: 'Trà', variantTitle: null, ordered: 1, remaining: 1 }]);
    expect(canRequestReturn({ buyerStatus: 'completed' })).toBe(true);
    expect(canRequestReturn({ buyerStatus: 'preparing' })).toBe(false);
  });
});

// E13-T03 (ADR-035 D3, store R43): the window the store sent, compared with the clock; nothing computed here.
describe('return window', () => {
  const ENDS = '2026-12-11T17:00:00Z';
  const completed = { buyerStatus: 'completed', returnWindowEndsAt: ENDS };
  const at = (iso) => Date.parse(iso);

  it('is none without an end, open before it and closed at or after it (the end is exclusive)', () => {
    expect(returnWindow({ buyerStatus: 'completed', returnWindowEndsAt: null }, at(ENDS))).toEqual({ state: 'none', remainingMs: null });
    expect(returnWindow(undefined)).toEqual({ state: 'none', remainingMs: null });
    expect(returnWindow(completed, at('2026-12-11T16:59:59.999Z'))).toEqual({ state: 'open', remainingMs: 1 });
    expect(returnWindow(completed, at(ENDS))).toEqual({ state: 'closed', remainingMs: 0 });
    expect(returnWindow(completed, at('2026-12-20T00:00:00Z')).state).toBe('closed');
  });

  it('offers the request only for a completed order whose window is not closed', () => {
    expect(canRequestReturn(completed, at('2026-12-10T00:00:00Z'))).toBe(true);
    expect(canRequestReturn(completed, at(ENDS))).toBe(false);
    expect(canRequestReturn({ buyerStatus: 'completed', returnWindowEndsAt: null })).toBe(true);
    expect(canRequestReturn({ buyerStatus: 'preparing', returnWindowEndsAt: ENDS }, at('2026-12-10T00:00:00Z'))).toBe(false);
  });

  describe('live', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('closes at the end instant and calls onClosed once', () => {
      vi.setSystemTime(at('2026-12-11T16:59:00Z'));
      const onClosed = vi.fn();
      const { result } = renderHook(() => useReturnWindow(completed, onClosed));
      expect(result.current).toMatchObject({ state: 'open', canRequest: true });
      act(() => vi.advanceTimersByTime(61_000));
      expect(result.current).toMatchObject({ state: 'closed', remainingMs: 0, canRequest: false });
      expect(onClosed).toHaveBeenCalledTimes(1);
      act(() => vi.advanceTimersByTime(120_000));
      expect(onClosed).toHaveBeenCalledTimes(1);
    });

    it('does not call onClosed for a window that was already closed when loaded', () => {
      vi.setSystemTime(at('2026-12-12T00:00:00Z'));
      const onClosed = vi.fn();
      const { result } = renderHook(() => useReturnWindow(completed, onClosed));
      expect(result.current.state).toBe('closed');
      expect(onClosed).not.toHaveBeenCalled();
    });
  });
});

describe('returnProblem', () => {
  const reasoned = (kind, ...names) => ({ kind, hasReason: (name) => names.includes(name) });
  it('maps each final backend reason code', () => {
    expect(returnProblem(null)).toBeNull();
    const cases = [
      [ErrorKind.CONFLICT, 'returnNotDelivered', 'request', 'notDelivered'],
      [ErrorKind.CONFLICT, 'returnWindowClosed', 'request', 'windowClosed'],
      [ErrorKind.CONFLICT, 'returnQuantityExceeded', 'request', 'quantityExceeded'],
      [ErrorKind.CONFLICT, 'returnAlreadyInspected', 'cancel', 'alreadyInspected'],
      [ErrorKind.CONFLICT, 'returnCanceled', 'cancel', 'canceled'],
      [ErrorKind.CONFLICT, 'returnNotActionable', 'cancel', 'notActionable'],
      [ErrorKind.VALIDATION, 'returnNoLines', 'request', 'invalid'],
      [ErrorKind.VALIDATION, 'returnLineInvalid', 'request', 'invalid'],
      [ErrorKind.VALIDATION, 'returnQuantityInvalid', 'request', 'invalid'],
    ];
    for (const [kind, name, action, expected] of cases) expect(returnProblem(reasoned(kind, name), action)).toBe(expected);
  });
  it('does not know the old provisional names, and keeps the staff-side codes generic', () => {
    expect(returnProblem(reasoned(ErrorKind.CONFLICT, 'notFulfilled'))).toBe('refused');
    expect(returnProblem(reasoned(ErrorKind.CONFLICT, 'notCancelable'), 'cancel')).toBe('notCancelable');
    for (const name of ['returnNotRefundableAutomatically', 'returnRefundBalanceTooLow']) expect(returnProblem(reasoned(ErrorKind.CONFLICT, name), 'request')).toBe('refused');
    expect(returnProblem(reasoned(ErrorKind.VALIDATION, 'returnQuantityOutOfBounds'))).toBe('invalid');
  });
  it('falls back to the status when the reason is missing or unknown', () => {
    expect(returnProblem({ kind: ErrorKind.CONFLICT }, 'request')).toBe('refused');
    expect(returnProblem({ kind: ErrorKind.CONFLICT }, 'cancel')).toBe('notCancelable');
    expect(returnProblem({ kind: ErrorKind.NOT_FOUND })).toBe('notFound');
    expect(returnProblem({ kind: ErrorKind.VALIDATION })).toBe('invalid');
    expect(returnProblem({ kind: ErrorKind.UNAUTHORIZED })).toBe('signIn');
    expect(returnProblem({ kind: ErrorKind.FORBIDDEN })).toBe('signIn');
    expect(returnProblem({ kind: ErrorKind.SERVER })).toBe('failed');
    expect(returnProblem(new TypeError('x'))).toBe('invalid');
  });
});

describe('routes on the mock', () => {
  it('requests, lists and cancels a return of a completed order, sending no price and only the asked lines', async () => {
    signIn();
    const api = client();
    const order = 'order_mock_past_1';
    const lineItemId = `${order}:var_mock_06_1`;
    const created = await requestReturn(api, order, { lines: [{ lineItemId, quantity: 1, reasonId: 'retrsn_damaged', note: '  Hộp bị móp  ' }, { lineItemId: 'ignored', quantity: 0 }] });
    expect(created).toMatchObject({ status: 'requested', orderId: order, refundAmount: 0, items: [{ lineItemId, quantity: 1, receivedQuantity: 0, reasonId: 'retrsn_damaged' }] });
    expect((await fetchOrderReturns(api, order)).map((r) => r.id)).toEqual([created.id]);
    expect((await cancelReturn(api, created.id)).status).toBe('canceled');
    expect((await cancelReturn(api, created.id)).status).toBe('canceled');
    // The canceled units are free again.
    expect(await requestReturn(api, order, { lines: [{ lineItemId, quantity: 2 }] })).toMatchObject({ status: 'requested' });
  });

  it('never sends a request that has no unit, a fraction or a long note', async () => {
    signIn();
    const api = client();
    await expect(requestReturn(api, 'order_mock_past_1', { lines: [{ lineItemId: 'x', quantity: 0 }] })).rejects.toBeInstanceOf(TypeError);
    await expect(requestReturn(api, 'order_mock_past_1', { lines: [{ lineItemId: 'x', quantity: 1.5 }] })).rejects.toBeInstanceOf(TypeError);
    await expect(requestReturn(api, 'order_mock_past_1', { lines: [{ lineItemId: 'x', quantity: 1, note: 'a'.repeat(501) }] })).rejects.toBeInstanceOf(TypeError);
    await expect(requestReturn(api, 'order_mock_past_1', { lines: [{ lineItemId: 'x', quantity: 1, reasonId: 'retrsn_made_up' }] })).rejects.toBeInstanceOf(TypeError);
  });

  it('refuses with the reasons the live service names', async () => {
    signIn();
    const api = client();
    const line = (order, variant) => `${order}:${variant}`;
    const exceeded = await refusal(requestReturn(api, 'order_mock_past_3', { lines: [{ lineItemId: line('order_mock_past_3', 'var_mock_25_1'), quantity: 2 }] }));
    expect(exceeded.status).toBe(409);
    expect(returnProblem(exceeded)).toBe('quantityExceeded');
    const closed = await refusal(requestReturn(api, MOCK_RETURN_CLOSED_ORDER, { lines: [{ lineItemId: `${MOCK_RETURN_CLOSED_ORDER}:var_mock_01_1`, quantity: 1 }] }));
    expect(returnProblem(closed)).toBe('windowClosed');
    const early = await refusal(requestReturn(api, 'order_mock_past_5', { lines: [{ lineItemId: 'order_mock_past_5:x', quantity: 1 }] }));
    expect(returnProblem(early)).toBe('notDelivered');
    expect(returnProblem(await refusal(fetchOrderReturns(api, 'order_unknown')))).toBe('notFound');
  });

  it('shows seeded inspected returns and refuses to cancel them', async () => {
    signIn();
    const api = client();
    const [received] = await fetchOrderReturns(api, MOCK_RETURN_INSPECTED_ORDER);
    expect(received).toMatchObject({ status: 'received', refundAmount: 45000 });
    const [partial] = await fetchOrderReturns(api, MOCK_RETURN_PARTIAL_ORDER);
    expect(partial.status).toBe('partially_received');
    expect(returnProblem(await refusal(cancelReturn(api, partial.id)), 'cancel')).toBe('alreadyInspected');
    expect(returnProblem(await refusal(cancelReturn(api, 'ret_none')), 'cancel')).toBe('notFound');
  });

  it('needs the buyer\'s session', async () => {
    const api = client();
    expect(returnProblem(await refusal(fetchOrderReturns(api, 'order_mock_past_1')))).toBe('signIn');
  });
});

describe('useOrderReturns', () => {
  it('reads nothing until signed in, then requests and shows the new return', async () => {
    const api = client();
    const { result } = renderHook(() => useOrderReturns('order_mock_past_1'), { wrapper: wrapperFor(api) });
    expect(result.current.enabled).toBe(false);
    act(() => { signIn(); });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.returns).toEqual([]);
    await act(async () => { await result.current.request({ lines: [{ lineItemId: 'order_mock_past_1:var_mock_06_1', quantity: 2 }] }); });
    await waitFor(() => expect(result.current.returns).toHaveLength(1));
    await act(async () => { await result.current.cancel(result.current.returns[0].id); });
    await waitFor(() => expect(result.current.returns[0].status).toBe('canceled'));
  });

  it('keeps the problem of a refused request', async () => {
    signIn();
    const { result } = renderHook(() => useOrderReturns(MOCK_RETURN_CLOSED_ORDER), { wrapper: wrapperFor(client()) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.request({ lines: [{ lineItemId: `${MOCK_RETURN_CLOSED_ORDER}:var_mock_01_1`, quantity: 1 }] }).catch(() => {}); });
    await waitFor(() => expect(result.current.requestProblem).toBe('windowClosed'));
  });
});
