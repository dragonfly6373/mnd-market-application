import { createQueryClient, createStorefrontApiClient, useSessionStore } from '@mnd-market/shared-logic';
import { createStorefrontMockFetch } from '@mnd-market/shared-logic/mocks';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.jsx';
import { routes } from '../app/routes.jsx';

// The pending surveys (E04-T02, ADR-016 D2, D3, D8) against the survey mock (the built E16-T08 shapes).
function renderAt(path) {
  const fetchImpl = vi.fn(createStorefrontMockFetch());
  const router = createMemoryRouter(routes, { initialEntries: ['/zapps/42' + path], basename: '/zapps/42' });
  const view = render(<App router={router} queryClient={createQueryClient({ queries: { retryDelay: 0 } })} apiClient={createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl })} />);
  const calls = () => fetchImpl.mock.calls.map(([url]) => new URL(String(url), 'http://x').pathname);
  return { ...view, router, calls };
}

beforeEach(() => {
  localStorage.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});
afterEach(() => vi.restoreAllMocks());

describe('surveys page', () => {
  it('signed out: asks to sign in and reads nothing', async () => {
    const { calls } = renderAt('/surveys');
    expect(await screen.findByText('Đăng nhập để xem khảo sát')).toBeTruthy();
    expect(calls().some((p) => p.includes('/surveys'))).toBe(false);
  });

  it('lists the pending surveys with the stall names, and passes axe', async () => {
    useSessionStore.getState().signIn('id-token-1');
    const { container } = renderAt('/surveys');
    const list = await screen.findByRole('list', { name: 'Khảo sát' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('Khảo sát sau giao hàng')).toBeTruthy();
    await waitFor(() => expect(within(list).getByText('Cơm Nhà Lan')).toBeTruthy());
    expect(within(list).getAllByRole('link', { name: 'Trả lời' })[0].getAttribute('href')).toBe('/zapps/42/surveys/sv_mock_csat?invitation=inv_mock_1');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('skips a survey after confirming, and the list refreshes without it', async () => {
    const user = userEvent.setup();
    useSessionStore.getState().signIn('id-token-1');
    const { calls } = renderAt('/surveys');
    await screen.findByRole('list', { name: 'Khảo sát' });
    await user.click(screen.getByRole('button', { name: 'Bỏ qua khảo sát Góp ý nhanh' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Bỏ qua khảo sát?' })).getByRole('button', { name: 'Bỏ qua' }));
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Khảo sát' })).getAllByRole('listitem')).toHaveLength(1));
    expect(calls().filter((p) => p.endsWith('/dismissal'))).toHaveLength(1);
  });

  it('is reachable from the account menu', async () => {
    useSessionStore.getState().signIn('id-token-1');
    const { container } = renderAt('/');
    await waitFor(() => expect(container.querySelector('.app-account')).toBeTruthy());
    expect(container.querySelector('a[href="/zapps/42/surveys"]')).toBeTruthy();
  });
});
