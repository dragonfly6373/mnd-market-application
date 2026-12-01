import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, MOCK_STALLS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Stall detail (E02-T03) in the Mini App, under its basename, at 21:15 market time against the provisional
// mock (E19-T04, R8): the evening stall is selling.
const NIGHT = new Date('2026-11-23T21:15:00+07:00');

function renderAt(path, { zalo } = {}) {
  const fetchImpl = vi.fn(createStorefrontMockFetch());
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const view = render(
    <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} zalo={zalo} />,
  );
  return { ...view, router };
}

const titles = () => within(screen.getByRole('list', { name: 'Món ăn' })).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NIGHT);
  localStorage.clear();
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

afterEach(() => vi.useRealTimers());

describe('buyer-zalo-app stall detail', () => {
  it('opens a stall from home under the basename, without its Zalo user ID on screen', async () => {
    const user = userEvent.setup();
    const { container, router } = renderAt('/');
    await waitFor(() => expect(titles()).toHaveLength(4));
    await user.click(screen.getAllByRole('link', { name: 'Ăn Vặt Bé Na' })[0]);

    expect(await screen.findByRole('heading', { level: 1, name: 'Ăn Vặt Bé Na' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/zapps/42/stalls/stl_mock_evening');
    expect(screen.getByText('Block A, Kiot 07')).toBeTruthy();
    expect(screen.getByText('Đang bán')).toBeTruthy();
    await waitFor(() => expect(titles()).toHaveLength(12));
    expect(container.innerHTML).not.toContain(MOCK_STALLS.find((s) => s.id === 'stl_mock_evening').zaloUserId);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('explains a closed stall, and shows not found for an unknown one', async () => {
    const { unmount } = renderAt('/stalls/stl_mock_lunch');
    expect(await screen.findByText('Gian hàng chưa mở bán lúc này. Bạn có thể đặt món trong giờ mở cửa 10:00 – 14:00.')).toBeTruthy();
    unmount();
    renderAt('/stalls/stl_missing');
    expect(await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy gian hàng' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về trang chủ' }).getAttribute('href')).toBe('/zapps/42');
  });
});

describe('buyer-zalo-app contact via Zalo (E02-T11; ADR-003 D6)', () => {
  const EVENING_ZALO_ID = MOCK_STALLS.find((s) => s.id === 'stl_mock_evening').zaloUserId;
  const binding = (openChat) => ({ getAccessToken: async () => 'zat_lan', getPhoneToken: async () => null, saveImage: async () => {}, openChat });

  it('opens a chat with the seller of an opted-in stall, with no pre-filled message and no ID on screen', async () => {
    const user = userEvent.setup();
    const openChat = vi.fn(async () => {});
    const { container } = renderAt('/stalls/stl_mock_evening', { zalo: binding(openChat) });
    await user.click(await screen.findByRole('button', { name: 'Liên hệ qua Zalo' }));
    expect(openChat).toHaveBeenCalledExactlyOnceWith(EVENING_ZALO_ID);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(container.innerHTML).not.toContain(EVENING_ZALO_ID);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('says so when Zalo cannot open the chat, without the ID or a log', async () => {
    const user = userEvent.setup();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = renderAt('/stalls/stl_mock_evening', { zalo: binding(vi.fn(async () => Promise.reject(new Error(`openChat failed for ${EVENING_ZALO_ID}`)))) });
    await user.click(await screen.findByRole('button', { name: 'Liên hệ qua Zalo' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Không mở được Zalo. Vui lòng thử lại.');
    expect(container.innerHTML).not.toContain(EVENING_ZALO_ID);
    expect(log.mock.calls.flat().join(' ')).not.toContain(EVENING_ZALO_ID);
    log.mockRestore();
  });

  it('shows no contact for a stall that has not opted in', async () => {
    const openChat = vi.fn();
    renderAt('/stalls/stl_mock_lunch', { zalo: binding(openChat) });
    expect(await screen.findByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Liên hệ qua Zalo' })).toBeNull();
    expect(openChat).not.toHaveBeenCalled();
  });
});
