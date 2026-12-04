// Mini App shell (Storefront SAD §3, §4). Zalo draws the top bar (title and back button from
// app-config.json); below it, a slim bar holds only the account entry (ADR-012 D1), then the page content and
// the bottom navigation. The shell re-reads the selected cluster once per start, so one the backend no longer
// returns is cleared (E02-T01); it claims guest carts at sign-in (ADR-005 D5) and keeps the session alive
// (ADR-012 D4).
import { SessionStatus, forgetZaloDevice, signInPath, useAccountCacheReset, useAllCarts, useChatCacheReset, useInboxCacheReset, useInboxUnreadCount, useGuestCartClaim, useRestoreOpenCarts, useOrderCacheReset, useSelectedClusterCheck, useSessionStore, useZaloSessionRenewal } from '@mnd-market/shared-logic';
import { Icon } from '@mnd-market/ui';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useZalo } from './zalo.js';

export const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', icon: 'home-outline', end: true },
  { to: '/cart', label: 'Giỏ hàng', icon: 'cart-outline', cart: true },
];

/** The item count over every stall's cart on the cart item (ADR-005 D8). The link reads "Giỏ hàng 2 món": the visible number is part of its name. */
function useCartCount() {
  return useAllCarts().count;
}

function CartCount({ count }) {
  if (!count) return null;
  return (
    <span className="app-nav__count">
      {count}
      <span className="visually-hidden"> món</span>
    </span>
  );
}

const here = (location) => `${location.pathname}${location.search}`;
/** Closes the account menu after a choice, as a native menu would. */
const closeMenu = (event) => event.currentTarget.closest('details')?.removeAttribute('open');

/** Sign-out ends the session and forgets this device, so the next sign-in asks for the phone (ADR-012 D3). */
function signOut(event) {
  closeMenu(event);
  forgetZaloDevice();
  useSessionStore.getState().signOut();
}

/** The unread inbox count after "Hộp thư" in the account menu; hidden for 0. The visible number is part of the link's name. */
function UnreadCount({ count }) {
  if (!count) return null;
  return (
    <span className="app-nav__count">
      {count}
      <span className="visually-hidden"> chưa đọc</span>
    </span>
  );
}

/** "Đăng nhập" when signed out; "Tài khoản" with "Đơn hàng của tôi" and "Đăng xuất" when signed in (ADR-012 D1). */
function AccountEntry() {
  const unread = useInboxUnreadCount();
  const status = useSessionStore((state) => state.status);
  const location = useLocation();
  if (status === SessionStatus.SIGNED_IN) {
    return (
      <details className="app-account">
        <summary className="app-account__toggle">
          <Icon name="account-circle" />
          <span>Tài khoản</span>
          {unread > 0 && <span className="app-account__dot" aria-hidden="true" />}
        </summary>
        <div className="app-account__menu">
          <Link to="/account" className="app-account__item" onClick={closeMenu}>
            <Icon name="account-outline" />
            Tài khoản của tôi
          </Link>
          <Link to="/orders" className="app-account__item" onClick={closeMenu}>
            <Icon name="receipt-text-outline" />
            Đơn hàng của tôi
          </Link>
          <Link to="/bookings" className="app-account__item" onClick={closeMenu}>
            <Icon name="calendar-clock-outline" />
            Lịch đặt của tôi
          </Link>
          <Link to="/inbox" className="app-account__item" onClick={closeMenu}>
            <Icon name="bell-outline" />
            Hộp thư
            <UnreadCount count={unread} />
          </Link>
          <Link to="/surveys" className="app-account__item" onClick={closeMenu}>
            <Icon name="clipboard-text-outline" />
            Khảo sát
          </Link>
          <button type="button" className="button button--secondary" onClick={signOut}>
            Đăng xuất
          </button>
        </div>
      </details>
    );
  }
  if (location.pathname === '/sign-in') return null;
  return (
    <Link to={signInPath(here(location))} className="app-account__toggle">
      <Icon name="account-circle-outline" />
      <span>Đăng nhập</span>
    </Link>
  );
}

/** A session that could not be renewed (ADR-012 D4): the buyer signs in again, or dismisses it. */
function ExpiredNotice() {
  const location = useLocation();
  if (location.pathname === '/sign-in') return null;
  return (
    <p className="app-notice" role="status">
      <span>Phiên đăng nhập đã hết hạn.</span>
      <Link to={signInPath(here(location))}>Đăng nhập lại</Link>
      <button type="button" className="app-notice__close" aria-label="Đóng thông báo" onClick={() => useSessionStore.getState().signOut()}>
        <Icon name="close" />
      </button>
    </p>
  );
}

export function AppLayout() {
  useSelectedClusterCheck();
  useGuestCartClaim();
  useRestoreOpenCarts();
  // Every order query (with the buyer's address and the payee) is dropped when the session changes (E02-T29).
  useOrderCacheReset();
  useInboxCacheReset();
  useAccountCacheReset();
  useChatCacheReset();
  const { renewing } = useZaloSessionRenewal(useZalo());
  const expired = useSessionStore((state) => state.status === SessionStatus.EXPIRED);
  const cartCount = useCartCount();
  return (
    <div className="app-shell">
      <header className="app-bar">
        <AccountEntry />
      </header>
      {expired && !renewing && <ExpiredNotice />}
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
                {item.cart && <CartCount count={cartCount} />}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
