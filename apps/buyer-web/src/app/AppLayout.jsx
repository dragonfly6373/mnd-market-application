// App shell (Storefront SAD §4): header, content, and the main navigation, which sits at the bottom of the
// screen below the tablet breakpoint and in the header from it. E02 adds the cart, orders, and account items.
// The header shows the selected cluster and links to the picker (E02-T01), and the shell re-reads that
// cluster once per start, so one the backend no longer returns is cleared. The account entry (E02-T05,
// ADR-004 D8) signs in or out and, signed in, opens "Đơn hàng của tôi" (E02-T10); it never shows the buyer's
// name, email, or phone. Every order query is dropped when the session changes (useOrderCacheReset).
import { SessionStatus, searchPath, signInPath, useAccountCacheReset, useAllCarts, useChatCacheReset, useInboxCacheReset, useInboxUnreadCount, useClusterStore, useGuestCartClaim, useRestoreOpenCarts, useOrderCacheReset, useSelectedClusterCheck, useSessionStore } from '@mnd-market/shared-logic';
import { HeaderSearch, Icon } from '@mnd-market/ui';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';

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

const NO_SEARCH_BAR = ['/search', '/sign-in', '/auth', '/checkout', '/clusters'];

/**
 * The search entry (ADR-030 D1): a strip below the header, outside it so the first-paint shell's header box stays the same (ADR-010 D4).
 * It only navigates to `/search?q=`; it reads nothing while the buyer types. Hidden without a cluster and on the pages listed above.
 */
function SearchStrip() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const hasCluster = useClusterStore((state) => state.cluster !== null);
  if (!hasCluster || NO_SEARCH_BAR.some((hidden) => pathname === hidden || pathname.startsWith(`${hidden}/`))) return null;
  return (
    <div className="app-search">
      <HeaderSearch onSearch={(q) => navigate(searchPath(q))} />
    </div>
  );
}

export function AppLayout() {
  useSelectedClusterCheck();
  useGuestCartClaim();
  useRestoreOpenCarts();
  useOrderCacheReset();
  useInboxCacheReset();
  useAccountCacheReset();
  useChatCacheReset();
  const cartCount = useCartCount();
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
            <Link to="/clusters" className="app-cluster" aria-label={`Chợ: ${clusterName}. Đổi chợ`}>
              <Icon name="map-marker-outline" />
              <span className="app-cluster__name">{clusterName}</span>
              <Icon name="chevron-down" />
            </Link>
          )}
          <AccountEntry />
          <nav className="app-nav" aria-label="Điều hướng chính">
            <ul className="app-nav__list">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} className="app-nav__link">
                    <Icon name={item.icon} />
                    <span className="app-nav__label" data-label={item.label}>
                      {item.label}
                    </span>
                    {item.cart && <CartCount count={cartCount} />}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <SearchStrip />
      <SessionExpiredNotice />
      <main id="main" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}

const here = (location) => `${location.pathname}${location.search}`;
/** Closes the account menu after a choice, as a native menu would. */
const closeMenu = (event) => event.currentTarget.closest('details')?.removeAttribute('open');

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

/** "Đăng nhập" when signed out; "Tài khoản" with "Đăng xuất" when signed in (memory only, ADR-004 D5). */
function AccountEntry() {
  const unread = useInboxUnreadCount();
  const location = useLocation();
  const status = useSessionStore((state) => state.status);
  if (status === SessionStatus.SIGNED_IN) {
    return (
      <details className="app-account">
        <summary className="app-account__toggle">
          <Icon name="account-circle" />
          <span className="app-account__label">Tài khoản</span>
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
          <Link to="/notifications" className="app-account__item" onClick={closeMenu}>
            <Icon name="bell-outline" />
            Thông báo đơn hàng
          </Link>
          <button type="button" className="button button--secondary" onClick={() => useSessionStore.getState().signOut()}>
            Đăng xuất
          </button>
        </div>
      </details>
    );
  }
  return (
    <Link to={signInPath(here(location))} className="app-account__toggle">
      <Icon name="account-circle-outline" />
      <span className="app-account__label">Đăng nhập</span>
    </Link>
  );
}

/** After a 401 for the session (ADR-004 D5). The guest cart IDs are untouched. */
function SessionExpiredNotice() {
  const location = useLocation();
  const status = useSessionStore((state) => state.status);
  if (status !== SessionStatus.EXPIRED) return null;
  return (
    <div className="app-notice" role="status">
      <Icon name="information-outline" />
      <span>Phiên đăng nhập đã hết hạn.</span>
      <Link to={signInPath(here(location))}>Đăng nhập lại</Link>
      <button type="button" className="app-notice__close" aria-label="Đóng thông báo" onClick={() => useSessionStore.getState().signOut()}>
        <Icon name="close" />
      </button>
    </div>
  );
}
