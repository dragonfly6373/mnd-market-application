import { createQueryClient, createStorefrontApiClient } from '@mnd-market/shared-logic';
import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '@mnd-market/ui/testing';
import { App } from './App.jsx';
import { routes } from './routes.jsx';

const TEST_KEY = 'pk_test_storefront';

function renderApp(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const fetchImpl = vi.fn();
  const view = render(
    <App router={router} queryClient={createQueryClient()} apiClient={createStorefrontApiClient({ publishableKey: TEST_KEY, fetchImpl })} />,
  );
  return { ...view, router, fetchImpl };
}

describe('buyer-web shell', () => {
  it('renders the home page inside the layout, with the current nav item marked', async () => {
    const { container, fetchImpl } = renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Chợ gần bạn' })).toBeTruthy();
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(screen.getByRole('main').id).toBe('main');
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(nav.querySelector('[aria-current="page"]').textContent).toBe('Trang chủ');
    await waitFor(() => expect(document.title).toBe('Trang chủ · MND Market'));
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows the not-found page for an unknown path, with a way home', async () => {
    const { router, container } = renderApp('/khong-co');
    expect(await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy trang' })).toBeTruthy();
    expect(screen.getByRole('navigation').querySelector('[aria-current="page"]')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);

    screen.getByRole('link', { name: 'Về trang chủ' }).click();
    expect(await screen.findByRole('heading', { level: 1, name: 'Chợ gần bạn' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
  });

  it('offers a skip link to the main content', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('link', { name: 'Bỏ qua đến nội dung chính' }).getAttribute('href')).toBe('#main');
  });
});
