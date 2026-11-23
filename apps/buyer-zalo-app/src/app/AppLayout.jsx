// Mini App shell (Storefront SAD §3, §4). Zalo draws the top bar (title and back button from
// app-config.json), so the app has no header: the page content, then the bottom navigation. The shell
// re-reads the selected cluster once per start, so one the backend no longer returns is cleared (E02-T01).
import { useSelectedClusterCheck } from '@mnd-market/shared-logic';
import { Icon } from '@mnd-market/ui';
import { NavLink, Outlet } from 'react-router';

export const NAV_ITEMS = [{ to: '/', label: 'Trang chủ', icon: 'home-outline', end: true }];

export function AppLayout() {
  useSelectedClusterCheck();
  return (
    <div className="app-shell">
      <main id="main" className="app-main">
        <Outlet />
      </main>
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
  );
}
