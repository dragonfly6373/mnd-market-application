import { ApiRequestError, ErrorKind } from '@mnd-market/shared-logic';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { HeaderSearch, SearchFilters, SearchResults } from './Search.jsx';

// E10-T02 (ADR-030): the search entry and the results states, as shared-logic's useStoreSearch() returns them.
const HIT = { id: 'p1', title: 'Chè thái', subtitle: 'Chè Cô Tư', imageUrl: null, storeId: 'st_1', stall: { id: 'stl_1', name: 'Chè Cô Tư' }, stallPending: false };
const base = { status: 'ready', q: 'che', page: 1, pages: 1, total: 1, items: [HIT], error: null, onRetry: vi.fn(), onPage: vi.fn() };
const show = (over) => render(<SearchResults results={{ ...base, ...over }} renderStallLink={(hit) => <a href={`/stalls/${hit.stall.id}`}>Xem gian hàng</a>} homeLink={<a href="/">Về trang chủ</a>} />);

describe('category filter (E12-T04)', () => {
  const categories = { items: [{ id: 'cat_a', name: 'Cơm' }, { id: 'cat_b', name: 'Cà phê' }], isLoading: false, selectedId: 'cat_a', onSelect: vi.fn() };
  it('shows the chips with the choice pressed and reports a pick or "Tất cả" (null)', async () => {
    const user = userEvent.setup();
    const { container } = render(<SearchFilters filters={{ categories }} />);
    expect(screen.getByRole('button', { name: 'Cơm' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Cà phê' }));
    expect(categories.onSelect).toHaveBeenLastCalledWith('cat_b');
    await user.click(screen.getByRole('button', { name: 'Tất cả' }));
    expect(categories.onSelect).toHaveBeenLastCalledWith(null);
    expect(await axeViolations(container)).toEqual([]);
  });
  it('has no row without categories', () => {
    const { container } = render(<SearchFilters filters={{ categories: { ...categories, items: [] } }} />);
    expect(container.textContent).toBe('');
  });
  it('explains an empty filtered result neutrally and clears the filter', async () => {
    const user = userEvent.setup();
    const onClearFilters = vi.fn();
    const { container } = show({ status: 'empty', items: [], total: 0, filtered: true, onClearFilters });
    expect(screen.getByText('Chưa có kết quả cho “che” trong danh mục này')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(onClearFilters).toHaveBeenCalledOnce();
    expect(await axeViolations(container)).toEqual([]);
  });
  it('keeps the plain empty words without a filter', () => {
    show({ status: 'empty', items: [], total: 0, filtered: false });
    expect(screen.getByText('Không tìm thấy kết quả cho “che”')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Xóa bộ lọc' })).toBeNull();
  });
});

describe('HeaderSearch', () => {
  it('only reports the trimmed text on Enter, and ignores an empty one', async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(<HeaderSearch onSearch={onSearch} />);
    const box = screen.getByRole('searchbox', { name: 'Tìm trong toàn chợ' });
    expect(screen.getByRole('search', { name: 'Tìm kiếm trong chợ' })).toBeTruthy();
    await user.type(box, '   {Enter}');
    expect(onSearch).not.toHaveBeenCalled();
    await user.type(box, ' cơm gà {Enter}');
    expect(onSearch).toHaveBeenCalledExactlyOnceWith('cơm gà');
  });
});

describe('SearchResults', () => {
  it('shows the cards with the stall link, a status line and no score', async () => {
    const { container } = show({});
    expect(screen.getByRole('list', { name: 'Kết quả tìm kiếm' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Chè thái' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Xem gian hàng' }).getAttribute('href')).toBe('/stalls/stl_1');
    expect(screen.getByRole('status').textContent).toBe('1 kết quả, trang 1 trên 1');
    expect(screen.queryByRole('navigation', { name: 'Phân trang kết quả' })).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('leaves the link and the stall name out for a store that is not a stall', () => {
    show({ items: [{ ...HIT, stall: null }] });
    expect(screen.queryByRole('link', { name: 'Xem gian hàng' })).toBeNull();
    expect(screen.queryByText(/Gian hàng:/)).toBeNull();
  });

  it('pages with "Trang trước" and "Trang sau"', async () => {
    const user = userEvent.setup();
    const onPage = vi.fn();
    show({ page: 2, pages: 3, onPage });
    expect(screen.getByText('Trang 2 / 3')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Trang trước' }));
    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPage.mock.calls).toEqual([[1], [3]]);
  });

  it('disables the ends of the pager', () => {
    show({ page: 3, pages: 3 });
    expect(screen.getByRole('button', { name: 'Trang sau' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Trang trước' }).disabled).toBe(false);
  });

  it.each([
    [{ status: 'short', items: [] }, 'Nhập ít nhất 2 ký tự để tìm kiếm.'],
    [{ status: 'loading', items: [] }, 'Đang tìm…'],
    [{ status: 'empty', items: [], q: 'xyz' }, 'Không tìm thấy kết quả cho “xyz”'],
    [{ status: 'unavailable', items: [] }, 'Tìm kiếm chưa khả dụng'],
    [{ status: 'invalid', items: [] }, 'Từ khoá không hợp lệ'],
  ])('words the state %j', (over, text) => {
    show(over);
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('offers the way home when search is unavailable, and a retry on a failure', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { unmount } = show({ status: 'unavailable', items: [] });
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toBeTruthy();
    unmount();
    show({ status: 'error', items: [], error: new ApiRequestError({ kind: ErrorKind.SERVER, status: 500 }), onRetry });
    await user.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
