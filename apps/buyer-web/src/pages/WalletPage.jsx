// The wallet screen (Storefront SAD §4 J12; ADR-034 D2): the spendable balance and what is held. Top-up is not offered. Needs the buyer's session.
import { SessionStatus, useNow, useSessionStore, useWalletBalance } from '@mnd-market/shared-logic';
import { WalletBalance } from '@mnd-market/ui';
import { Link } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { SignInRequired } from './order-states.jsx';

export function WalletPage() {
  usePageTitle('Ví của tôi');
  const status = useSessionStore((s) => s.status);
  return (
    <section className="page wallet-page" aria-labelledby="wallet-title">
      <h1 id="wallet-title" className="page__title">
        Ví của tôi
      </h1>
      {status === SessionStatus.SIGNED_IN ? <Wallet /> : <SignInRequired returnTo="/account/wallet" title="Đăng nhập để xem ví" description="Ví được lưu trong tài khoản của bạn." />}
      <Link to="/account" className="button button--secondary">
        Về tài khoản
      </Link>
    </section>
  );
}

function Wallet() {
  const wallet = useWalletBalance();
  // ADR-035 D5: the clock ticks each second only while the store's `heldUntil` is ahead.
  const now = useNow(wallet.data?.heldUntil ?? null, 1000);
  return <WalletBalance wallet={wallet.data} isLoading={wallet.isPending} error={wallet.error} onRetry={() => wallet.refetch()} now={now} onHoldEnded={() => wallet.refetch()} />;
}
