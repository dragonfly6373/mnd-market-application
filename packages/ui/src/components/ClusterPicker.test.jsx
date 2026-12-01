import { ApiRequestError, ErrorKind } from '@mnd-market/shared-logic';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { ClusterPicker, LocationStatus } from './ClusterPicker.jsx';

const CLUSTERS = [
  { id: 'c1', name: 'Ehome 3', area: 'An Lạc, Bình Tân', salesChannelId: 's1', regionId: 'r', distanceM: 350 },
  { id: 'c2', name: 'Sunview Town', area: 'Hiệp Bình Phước, Thủ Đức', salesChannelId: 's2', regionId: 'r', distanceM: null },
];

const renderPicker = (props) => render(<ClusterPicker isLoading={false} clusters={CLUSTERS} onSelect={vi.fn()} {...props} />);

describe('ClusterPicker', () => {
  it('lists the clusters as buttons with area and distance, marks the selected one, and selects by keyboard', async () => {
    const onSelect = vi.fn();
    const { container } = renderPicker({ selectedId: 'c2', onSelect });
    const list = screen.getByRole('list', { name: 'Danh sách chợ' });
    const buttons = within(list).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Ehome 3An Lạc, Bình Tân350 m', 'Sunview TownHiệp Bình Phước, Thủ ĐứcĐang chọn']);
    expect(buttons[1].getAttribute('aria-current')).toBe('true');
    expect(buttons[0].hasAttribute('aria-current')).toBe(false);

    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toBe(buttons[0]);
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(CLUSTERS[0]);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows loading, then an error with a retry', async () => {
    const { rerender } = renderPicker({ isLoading: true, clusters: undefined });
    expect(screen.getByRole('status').textContent).toBe('Đang tải danh sách chợ…');
    const onRetry = vi.fn();
    rerender(<ClusterPicker isLoading={false} error={new ApiRequestError({ status: 0, kind: ErrorKind.NETWORK, errors: [] })} onRetry={onRetry} onSelect={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toContain('Không có kết nối mạng');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('explains an empty list without location, and offers all clusters when the location has none', async () => {
    const { rerender, container } = renderPicker({ clusters: [] });
    expect(screen.getByText('Chưa có chợ nào')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();

    const onShowAll = vi.fn();
    rerender(<ClusterPicker isLoading={false} clusters={[]} onSelect={vi.fn()} location={{ status: LocationStatus.ON, onRequest: vi.fn(), onShowAll }} />);
    expect(screen.getByText('Chưa có chợ nào phục vụ vị trí của bạn')).toBeTruthy();
    const showAll = screen.getAllByRole('button', { name: 'Xem tất cả chợ' });
    expect(showAll).toHaveLength(2);
    await userEvent.setup().click(showAll[1]);
    expect(onShowAll).toHaveBeenCalledOnce();
    expect(await axeViolations(container)).toEqual([]);
  });

  it.each([
    [LocationStatus.IDLE, '', 'Dùng vị trí của tôi', false],
    [LocationStatus.LOCATING, 'Đang lấy vị trí của bạn…', 'Dùng vị trí của tôi', true],
    [LocationStatus.UNAVAILABLE, 'Chưa lấy được vị trí lúc này. Danh sách được xếp theo tên.', 'Thử lấy vị trí lại', false],
    [LocationStatus.DENIED, 'Bạn chưa cho phép dùng vị trí. Danh sách được xếp theo tên.', null, false],
    [LocationStatus.ON, 'Các chợ phục vụ vị trí của bạn, gần nhất trước.', 'Xem tất cả chợ', false],
  ])('location %s: announces "%s" and offers "%s"', async (status, message, action, disabled) => {
    const onRequest = vi.fn();
    const { container } = renderPicker({ location: { status, onRequest, onShowAll: vi.fn() } });
    const live = container.querySelector('.location-panel__message');
    expect(live.getAttribute('role')).toBe('status');
    expect(live.textContent).toBe(message);
    const buttons = [...container.querySelectorAll('.location-panel button')];
    expect(buttons.map((b) => b.textContent)).toEqual(action ? [action] : []);
    if (action) expect(buttons[0].disabled).toBe(disabled);
    if (status === LocationStatus.IDLE) {
      await userEvent.setup().click(buttons[0]);
      expect(onRequest).toHaveBeenCalledOnce();
    }
    expect(await axeViolations(container)).toEqual([]);
  });

  it.each([
    [LocationStatus.IDLE, true],
    [LocationStatus.LOCATING, true],
    [LocationStatus.UNAVAILABLE, true],
    [LocationStatus.DENIED, false],
    [LocationStatus.ON, false],
  ])('location %s: shows the purpose line (Mini App, E02-T15) only while the buyer can ask: %s', async (status, shown) => {
    const purpose = 'Chia sẻ vị trí để xem các chợ gần bạn trước.';
    const { container } = renderPicker({ location: { status, onRequest: vi.fn(), onShowAll: vi.fn(), purpose } });
    expect(container.querySelector('.location-panel__purpose')?.textContent ?? null).toBe(shown ? purpose : null);
    // Not part of the live status, so it is read once, not announced on every change.
    expect(container.querySelector('.location-panel__message').textContent).not.toContain(purpose);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows no purpose line when the app passes none (the web)', () => {
    const { container } = renderPicker({ location: { status: LocationStatus.IDLE, onRequest: vi.fn(), onShowAll: vi.fn() } });
    expect(container.querySelector('.location-panel__purpose')).toBeNull();
  });

  it('has no location controls when the app passes none, and shows a notice', () => {
    const { container } = renderPicker({ notice: 'Chợ Ehome 3 không còn hoạt động. Vui lòng chọn chợ khác.' });
    expect(container.querySelector('.location-panel')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Chợ Ehome 3 không còn hoạt động. Vui lòng chọn chợ khác.');
  });
});
