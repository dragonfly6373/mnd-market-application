// The account page (Storefront SAD §4 J12; ADR-034 D2): the buyer's wallet balance with a link to the wallet screen. Needs the
// buyer's session; the balance is read with `GET /me/wallet` and kept in the query cache only.
import { SessionStatus, useSessionStore, useWalletBalance } from '@mnd-market/shared-logic';
import { Icon, WalletEntry } from '@mnd-market/ui';
import { Link } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { SignInRequired } from './order-states.jsx';

export function AccountPage() {
  usePageTitle('Tài khoản của tôi');
  const status = useSessionStore((s) => s.status);
  return (
    <section className="page account-page" aria-labelledby="account-title">
      <h1 id="account-title" className="page__title">
        Tài khoản của tôi
      </h1>
      {status === SessionStatus.SIGNED_IN ? <Account /> : <SignInRequired returnTo="/account" title="Đăng nhập để xem tài khoản" description="Ví và thông tin liên hệ được lưu trong tài khoản của bạn." />}
    </section>
  );
}

function Account() {
  const wallet = useWalletBalance();
  return (
    <>
    <WalletEntry
      wallet={wallet.data}
      isLoading={wallet.isPending}
      error={wallet.error}
      onRetry={() => wallet.refetch()}
      renderLink={(content, className) => (
        <Link to="/account/wallet" className={className}>
          {content}
        </Link>
      )}
    />
    <section className="account-wallet" aria-labelledby="account-contacts-title">
      <h2 id="account-contacts-title" className="order-detail__heading">
        Số điện thoại liên hệ
      </h2>
      <span className="order-detail__muted">Số khẩn cấp và số nhận thông báo quan trọng về đơn hàng.</span>
      <Link to="/account/contact-phones" className="button button--secondary">
        <Icon name="phone-outline" />
        Quản lý số liên hệ
      </Link>
    </section>
    </>
  );
}
