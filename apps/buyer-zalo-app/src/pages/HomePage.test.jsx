import { createQueryClient, createStorefrontApiClient, toClusterSummary, useClusterStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Home discovery (E02-T02) in the Mini App, under its basename, at a fixed night-time market clock.
const NIGHT = new Date('2026-11-23T21:15:00+07:00');

function renderHome(path = '/') {
  const fetchImpl = vi.fn(createStorefrontMockFetch());
  const router = createMemoryRouter(routes, { initialEntries: [`/zapps/42${path}`], basename: '/zapps/42' });
  const view = render(
    <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />,
  );
  const listingCalls = () => fetchImpl.mock.calls.map(([url]) => new URL(String(url), 'http://x')).filter((u) => u.pathname.endsWith('/listings'));
  return { ...view, router, listingCalls };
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

describe('buyer-zalo-app home discovery', () => {
  it('opens on the night slot with its default chip, and keeps filters in the URL under the basename', async () => {
    const user = userEvent.setup();
    const { container, router, listingCalls } = renderHome();
    expect(await screen.findByRole('heading', { level: 2, name: 'Ăn khuya' })).toBeTruthy();
    await waitFor(() => expect(titles()).toEqual(['Hủ tiếu gõ', 'Mì xào bò', 'Cháo lòng', 'Ốc len xào dừa']));
    expect(listingCalls().map((u) => [u.searchParams.get('categoryId'), u.searchParams.get('at')])).toEqual([['cat_mock_late_night', '21:15']]);
    expect(await axeViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Tự đến lấy' }));
    await waitFor(() => expect(router.state.location.search).toBe('?fulfillment=pickup'));
    expect(router.state.location.pathname).toBe('/zapps/42');
    await waitFor(() => expect(listingCalls()).toHaveLength(2));
    expect(screen.getByRole('link', { name: 'Đổi chợ' }).getAttribute('href')).toBe('/zapps/42/clusters');
  });
});
