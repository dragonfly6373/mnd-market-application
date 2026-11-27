import { ApiRequestError, ErrorKind, Fulfillment } from '@mnd-market/shared-logic';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { CategoryChips, FulfillmentFilter, ListingCard, ListingResults, SearchBox, TimeSlotHeading } from './Discovery.jsx';

const LISTING = { id: 'p1', title: 'Phở bò tái', imageUrl: null, price: 50000, stallId: 's1', stallName: 'Cơm Nhà Lan', operatingNow: true, fulfillmentModes: ['PICKUP'] };
const NBSP = ' ';

describe('TimeSlotHeading and SearchBox', () => {
  it('shows the slot label as a heading, and a labelled search form', async () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const onClear = vi.fn();
    const { container, rerender } = render(
      <>
        <TimeSlotHeading slot={{ label: 'Bữa trưa', icon: 'food-fork-drink' }} />
        <SearchBox value="" onChange={onChange} onSubmit={onSubmit} onClear={onClear} />
      </>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Bữa trưa' })).toBeTruthy();
    const box = screen.getByRole('searchbox', { name: 'Tìm món hoặc gian hàng' });
    expect(screen.getByRole('search', { name: 'Tìm món' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Xoá từ khoá' })).toBeNull();
    const user = userEvent.setup();
    await user.type(box, 'p');
    expect(onChange).toHaveBeenLastCalledWith('p');
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledOnce();
    rerender(
      <>
        <TimeSlotHeading slot={{ label: 'Bữa trưa', icon: 'food-fork-drink' }} />
        <SearchBox value="phở" onChange={onChange} onSubmit={onSubmit} onClear={onClear} />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Xoá từ khoá' }));
    expect(onClear).toHaveBeenCalledOnce();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('accepts at most the backend search length (100 characters, E02-T22)', () => {
    render(<SearchBox value="" onChange={() => {}} onSubmit={() => {}} onClear={() => {}} />);
    expect(screen.getByRole('searchbox', { name: 'Tìm món hoặc gian hàng' }).maxLength).toBe(100);
  });
});

describe('CategoryChips and FulfillmentFilter', () => {
  it('are groups of toggle buttons with exactly one pressed', async () => {
    const onSelect = vi.fn();
    const onChange = vi.fn();
    const { container } = render(
      <>
        <CategoryChips categories={[{ id: 'c1', name: 'Cơm' }, { id: 'c2', name: 'Ăn vặt' }]} selectedId="c2" onSelect={onSelect} />
        <FulfillmentFilter value={Fulfillment.PICKUP} onChange={onChange} />
      </>,
    );
    const categories = within(screen.getByRole('group', { name: 'Danh mục món' })).getAllByRole('button');
    expect(categories.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['Tất cả', 'false'], ['Cơm', 'false'], ['Ăn vặt', 'true']]);
    const modes = within(screen.getByRole('group', { name: 'Cách nhận món' })).getAllByRole('button');
    expect(modes.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['Tất cả', 'false'], ['Giao tận nơi', 'false'], ['Tự đến lấy', 'true']]);

    const user = userEvent.setup();
    await user.click(categories[0]);
    expect(onSelect).toHaveBeenLastCalledWith(null);
    await user.click(modes[1]);
    expect(onChange).toHaveBeenLastCalledWith(Fulfillment.SELF_DELIVERY);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('keep the category row with empty outlines and no control while loading, and show no row without categories (E02-T20)', async () => {
    const onSelect = vi.fn();
    const { container, rerender } = render(<CategoryChips categories={[]} selectedId={null} onSelect={onSelect} isLoading />);
    const row = container.querySelector('.chip-group--scroll');
    expect(row.getAttribute('aria-hidden')).toBe('true');
    expect(row.querySelectorAll('.chip--placeholder')).toHaveLength(3);
    expect(row.querySelectorAll('button, a, [tabindex]')).toHaveLength(0);
    expect(row.textContent).toBe('');
    expect(screen.queryByRole('group')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);

    rerender(<CategoryChips categories={[]} selectedId={null} onSelect={onSelect} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('ListingCard', () => {
  it('shows the dish, stall, VND price, and whether it is on sale; an image is decorative', () => {
    const { container, rerender } = render(<ListingCard listing={LISTING} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Phở bò tái' })).toBeTruthy();
    expect(container.textContent).toBe(`Phở bò táiCơm Nhà Lan50.000${NBSP}₫Đang bán`);
    rerender(<ListingCard listing={{ ...LISTING, imageUrl: 'https://img.example.vn/p1.jpg', price: null, operatingNow: false }} />);
    expect(container.querySelector('img').getAttribute('alt')).toBe('');
    expect(container.textContent).toBe('Phở bò táiCơm Nhà LanChưa mở bán');
  });
});

describe('ListingResults', () => {
  const props = { isLoading: false, onRetry: vi.fn(), onLoadMore: vi.fn(), onClearFilters: vi.fn() };

  it('lists the cards, announces the count, and loads more', async () => {
    const onLoadMore = vi.fn();
    const { container, rerender } = render(<ListingResults {...props} listings={[LISTING]} hasMore onLoadMore={onLoadMore} />);
    expect(within(screen.getByRole('list', { name: 'Món ăn' })).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toBe('Đang hiện 1 món, còn thêm');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Xem thêm' }));
    expect(onLoadMore).toHaveBeenCalledOnce();
    expect(await axeViolations(container)).toEqual([]);

    rerender(<ListingResults {...props} listings={[LISTING]} hasMore isLoadingMore />);
    expect(screen.getByRole('button', { name: 'Đang tải…' }).disabled).toBe(true);
    rerender(<ListingResults {...props} listings={[LISTING]} hasMore={false} />);
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('1 món');
  });

  it('shows loading, offline (network) with retry, and both empty states', async () => {
    const onRetry = vi.fn();
    const onClearFilters = vi.fn();
    const { rerender } = render(<ListingResults {...props} isLoading listings={undefined} />);
    expect(screen.getByRole('status').textContent).toBe('Đang tải món…');

    rerender(<ListingResults {...props} listings={undefined} onRetry={onRetry} error={new ApiRequestError({ status: 0, kind: ErrorKind.NETWORK, errors: [] })} />);
    expect(screen.getByRole('alert').textContent).toContain('Không có kết nối mạng');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(<ListingResults {...props} listings={[]} filtered onClearFilters={onClearFilters} />);
    expect(screen.getByText('Không tìm thấy món phù hợp')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Xoá bộ lọc' }));
    expect(onClearFilters).toHaveBeenCalledOnce();

    rerender(<ListingResults {...props} listings={[]} filtered={false} />);
    expect(screen.getByText('Chưa có món nào trong chợ')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps loaded cards when a later page fails, with a retry below them', () => {
    render(<ListingResults {...props} listings={[LISTING]} hasMore error={new ApiRequestError({ status: 503, kind: ErrorKind.SERVER, errors: [] })} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('alert').textContent).toContain('Hệ thống đang bận');
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull();
  });
});
