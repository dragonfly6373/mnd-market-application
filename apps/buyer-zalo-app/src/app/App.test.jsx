import { createQueryClient, createStorefrontApiClient } from '@mnd-market/shared-logic';
import { axeViolations } from '@mnd-market/ui/testing';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App.jsx';
import { routes } from './routes.jsx';

const TEST_KEY = 'pk_test_storefront';

function renderApp(path, basename = '/zapps/42') {
  const router = createMemoryRouter(routes, { initialEntries: [`${basename}${path}`], basename });
  const fetchImpl = vi.fn();
  const view = render(<App router={router} queryClient={createQueryClient()} apiClient={createStorefrontApiClient({ publishableKey: TEST_KEY, fetchImpl })} />);
  return { ...view, router, fetchImpl };
}

describe('buyer-zalo-app shell', () => {
  it('renders the home page under the Mini App basename, with no header of its own', async () => {
    const { container, fetchImpl } = renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Chợ gần bạn' })).toBeTruthy();
    expect(screen.queryByRole('banner')).toBeNull();
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    const current = nav.querySelector('[aria-current="page"]');
    expect(current.textContent).toBe('Trang chủ');
    expect(current.getAttribute('href')).toBe('/zapps/42');
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('puts the content before the navigation, so no skip link is needed', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    const main = screen.getByRole('main');
    const nav = screen.getByRole('navigation');
    expect(main.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the not-found page for an unknown path and links home within the basename', async () => {
    const { router, container } = renderApp('/khong-co');
    expect(await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy trang' })).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    screen.getByRole('link', { name: 'Về trang chủ' }).click();
    expect(await screen.findByRole('heading', { level: 1, name: 'Chợ gần bạn' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/zapps/42');
  });
});
