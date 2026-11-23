// App shell (Storefront SAD §4): header, content, and the main navigation, which sits at the bottom of the
// screen below the tablet breakpoint and in the header from it. E02 adds the cart, orders, and account items.
import { Link, NavLink, Outlet } from 'react-router';
import { Icon } from '../components/Icon.jsx';

export const NAV_ITEMS = [{ to: '/', label: 'Trang chủ', icon: 'home-outline', end: true }];

export function AppLayout() {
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
