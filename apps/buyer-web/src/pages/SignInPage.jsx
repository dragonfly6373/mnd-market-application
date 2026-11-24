// Sign-in (Storefront SAD §4 J8; ADR-004 D1, D2, D6). Reached from the header, and from checkout in E02-T06,
// with `?returnTo=<path>`. The button leaves for the backend's OIDC issuer, where Google is offered.
import { SessionStatus, safeReturnPath, useSessionStore } from '@mnd-market/shared-logic';
import { EmptyState, ErrorState, Icon } from '@mnd-market/ui';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { useSignIn } from '../app/sign-in.js';

export function SignInPage() {
  usePageTitle('Đăng nhập');
  const [searchParams] = useSearchParams();
  const returnTo = safeReturnPath(searchParams.get('returnTo') ?? '/');
  const status = useSessionStore((state) => state.status);
  const signIn = useSignIn();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState(null);

  const start = () => {
    setLeaving(true);
    setError(null);
    signIn.start(returnTo).catch((reason) => {
      setLeaving(false);
      setError(reason);
    });
  };

  return (
    <section className="page sign-in" aria-labelledby="sign-in-title">
      <h1 id="sign-in-title" className="page__title">
        Đăng nhập
      </h1>
      {status === SessionStatus.SIGNED_IN ? (
        <EmptyState
          icon="check-circle-outline"
          title="Bạn đã đăng nhập"
          action={
            <Link to={returnTo} className="button button--primary">
              Tiếp tục
            </Link>
          }
        />
      ) : !signIn.available ? (
        <EmptyState
          icon="information-outline"
          title="Chưa thể đăng nhập ở đây"
          description="Môi trường này chưa bật đăng nhập. Bạn vẫn có thể xem chợ và các gian hàng."
          action={
            <Link to="/" className="button button--secondary">
              Về trang chủ
            </Link>
          }
        />
      ) : (
        <div className="sign-in__body">
          {status === SessionStatus.EXPIRED && (
            <p className="sign-in__notice" role="status">
              <Icon name="information-outline" />
              <span>Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.</span>
            </p>
          )}
          {returnTo.startsWith('/checkout') && (
            <p className="sign-in__notice" role="status">
              <Icon name="information-outline" />
              <span>Đăng nhập để đặt món. Giỏ hàng và thông tin nhận món của bạn được giữ lại.</span>
            </p>
          )}
          <p>Đăng nhập bằng tài khoản Google để đặt món và theo dõi đơn hàng.</p>
          <button type="button" className="button button--primary sign-in__button" onClick={start} disabled={leaving}>
            <Icon name={leaving ? 'loading' : 'account-circle-outline'} className={leaving ? 'mdi-spin' : undefined} />
            {leaving ? 'Đang chuyển đến trang đăng nhập…' : 'Tiếp tục với Google'}
          </button>
          {error && <ErrorState error={error} onRetry={start} />}
        </div>
      )}
    </section>
  );
}
