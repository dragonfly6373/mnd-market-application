// App shell (Storefront SAD §4): header, content, and the main navigation, which sits at the bottom of the
// screen below the tablet breakpoint and in the header from it. E02 adds the cart, orders, and account items.
// The header shows the selected cluster and links to the picker (E02-T01), and the shell re-reads that
// cluster once per start, so one the backend no longer returns is cleared.
import { useClusterStore, useSelectedClusterCheck } from '@mnd-market/shared-logic';
import { Icon } from '@mnd-market/ui';
import { Link, NavLink, Outlet } from 'react-router';

export const NAV_ITEMS = [{ to: '/', label: 'Trang chủ', icon: 'home-outline', end: true }];

export function AppLayout() {
  useSelectedClusterCheck();
  const clusterName = useClusterStore((state) => state.cluster?.name ?? null);
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Bỏ qua đến nội dung chính
      </a>
      <header className="app-header">
        <div className="app-header__inner">
          <Link to="/" className="app-brand">
            <Icon name="storefront-outline" className="app-brand__icon" />
            <span>MND Market</span>
          </Link>
          {clusterName && (
            <Link to="/chon-cho" className="app-cluster" aria-label={`Chợ: ${clusterName}. Đổi chợ`}>
              <Icon name="map-marker-outline" />
              <span className="app-cluster__name">{clusterName}</span>
              <Icon name="chevron-down" />
            </Link>
          )}
          <nav className="app-nav" aria-label="Điều hướng chính">
            <ul className="app-nav__list">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} className="app-nav__link">
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
