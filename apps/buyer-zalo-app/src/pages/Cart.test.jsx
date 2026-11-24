import { createQueryClient, createStorefrontApiClient, toClusterSummary, useCartStore, useClusterStore } from '@mnd-market/shared-logic';
import { MOCK_CLUSTERS, createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// Cart (E02-T04, ADR-005) in the Mini App, under its basename, at 21:15 (the evening stall is selling).
const NBSP = ' ';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-23T21:15:00+07:00'));
  localStorage.clear();
  useCartStore.setState(useCartStore.getInitialState(), true);
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useClusterStore.getState().selectCluster(toClusterSummary(MOCK_CLUSTERS[0]));
});

afterEach(() => vi.useRealTimers());

describe('buyer-zalo-app cart', () => {
  it('adds from a stall, counts on the navigation, and shows the cart under the basename', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42/stalls/stl_mock_evening'], basename: '/zapps/42' });
    const { container } = render(
      <App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl: createStorefrontMockFetch() })} />,
    );
    await user.click(await screen.findByRole('button', { name: 'Thêm Cháo lòng vào giỏ' }));
    await user.click(screen.getByRole('button', { name: 'Thêm Cháo lòng vào giỏ' }));
    const cartLink = await screen.findByRole('link', { name: /^Giỏ hàng\s?2\s?món$/ });
    expect(cartLink.getAttribute('href')).toBe('/zapps/42/cart');

    await user.click(cartLink);
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Món trong giỏ' })).getAllByRole('listitem')).toHaveLength(1));
    expect(router.state.location.pathname).toBe('/zapps/42/cart');
    expect(screen.getByText('Tổng cộng').nextSibling.textContent).toBe(`70.000${NBSP}₫`);
    expect(screen.getByRole('link', { name: 'Ăn Vặt Bé Na' }).getAttribute('href')).toBe('/zapps/42/stalls/stl_mock_evening');
    expect(await axeViolations(container)).toEqual([]);
  });
});
