import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OrderReturnBadges, OrderReturns } from './Returns.jsx';

// E09-T05 (ADR-029 D6): the buyer-facing refusal copy for the final backend `reason` codes (store-api cd0bc301).
const ITEM = { id: 'ret_1', orderId: 'o1', displayId: '7', status: 'requested', refundAmount: 0, requestedAt: '2026-12-03T05:00:00Z', receivedAt: null, items: [] };
const flow = (over) => ({
  enabled: true, isLoading: false, error: null, onRetry: vi.fn(), returns: [ITEM], request: vi.fn(), requesting: false, requestProblem: null, resetRequest: vi.fn(),
  cancel: vi.fn(), canceling: false, cancelProblem: null, resetCancel: vi.fn(), ...over,
});
const show = (over) => render(<OrderReturns flow={flow(over)} canRequest lines={[{ lineItemId: 'l1', title: 'Cơm tấm', variantTitle: null, remaining: 1 }]} titles={new Map()} />);

describe('OrderReturns refusal copy', () => {
  it.each([
    ['alreadyInspected', 'Không hủy được yêu cầu này vì gian hàng đã bắt đầu kiểm hàng trả.'],
    ['canceled', 'Yêu cầu trả hàng này đã được hủy trước đó.'],
    ['notActionable', 'Yêu cầu trả hàng này hiện chưa thể hủy. Vui lòng thử lại sau.'],
    ['notCancelable', 'Không hủy được yêu cầu này vì gian hàng đã bắt đầu kiểm hàng hoặc yêu cầu đã đóng.'],
  ])('words the cancel problem %s', (cancelProblem, copy) => {
    show({ cancelProblem });
    expect(screen.getByRole('alert').textContent).toBe(copy);
  });

  it('falls back to the generic word for an unknown problem', () => {
    show({ cancelProblem: 'somethingNew' });
    expect(screen.getByRole('alert').textContent).toBe('Chưa thực hiện được. Vui lòng thử lại.');
  });
});

// E13-T01 (ADR-035 D1): the returns of an order inside an order-list row.
describe('OrderReturnBadges', () => {
  it('shows each return with its number and status, and nothing without a return', () => {
    const { container, rerender } = render(<OrderReturnBadges returns={[ITEM, { ...ITEM, id: 'ret_2', displayId: null, status: 'received' }, { ...ITEM, id: 'ret_3', displayId: '9', status: 'weird' }]} />);
    expect(screen.getByText('Yêu cầu trả hàng #7').parentElement.textContent).toBe('Yêu cầu trả hàng #7Đã gửi yêu cầu');
    expect(screen.getByText('Đã nhận hàng trả').parentElement.textContent).toBe('Yêu cầu trả hàngĐã nhận hàng trả');
    expect(screen.getByText('Đang xử lý')).toBeTruthy();
    rerender(<OrderReturnBadges returns={[]} />);
    expect(container.textContent).toBe('');
    rerender(<OrderReturnBadges />);
    expect(container.textContent).toBe('');
  });
});
