// Sign-in inside Zalo (Storefront SAD §4 J8; ADR-012). Reached from the account bar and, at checkout, from
// `403 signInRequired`, with `?returnTo=<path>`. One tap: Zalo's access token, and the phone consent only when
// this device has no trusted token (ADR-012 D2); then back to the path. A phone held by another account offers the identity link (ADR-014).
import { SessionStatus, SignInProblem, completeIdentityLink, loadCustomer, requestIdentityLink, safeReturnPath, signInAfterLink, signInWithZalo, useApiClient, useSessionStore } from '@mnd-market/shared-logic';
import { EmptyState, ErrorState, Icon, IdentityLink } from '@mnd-market/ui';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useZalo } from '../app/zalo.js';

/** Outcomes explained in words, each with what the buyer can do next. */
const EXPLAINED = {
  [SignInProblem.UNAVAILABLE]: {
    title: 'Chưa thể đăng nhập ở đây',
    description: 'Chỉ đăng nhập được khi mở MND Market trong Zalo. Bạn vẫn có thể xem chợ và các gian hàng.',
  },
  [SignInProblem.ZALO_UNAVAILABLE]: {
    title: 'Zalo chưa phản hồi',
    description: 'Vui lòng thử lại sau ít phút.',
    retry: true,
  },
  [SignInProblem.PHONE_INVALID]: {
    title: 'Chưa xác nhận được số điện thoại',
    description: 'Mã xác nhận của Zalo đã hết hạn hoặc không hợp lệ. Bạn có thể thử lại, hoặc tiếp tục mà không chia sẻ số điện thoại.',
    retry: true,
    skipPhone: true,
  },
  [SignInProblem.VERIFICATION_REQUIRED]: {
    title: 'Cần xác nhận số điện thoại',
    description: 'Tài khoản này đã có số điện thoại. Để đăng nhập trên máy này, hãy thử lại và đồng ý chia sẻ số điện thoại với Zalo.',
    retry: true,
  },
  [SignInProblem.MFA_REQUIRED]: {
    title: 'Tài khoản này dùng xác thực hai lớp',
    description: 'MND Market chưa hỗ trợ nhập mã xác thực. Vui lòng đăng nhập bằng tài khoản khác.',
  },
  [SignInProblem.ACCOUNT_REFUSED]: {
    title: 'Không thể đăng nhập bằng tài khoản này',
    description: 'Tài khoản không dùng được ở MND Market. Vui lòng thử tài khoản khác.',
  },
};

export function SignInPage() {
  const [searchParams] = useSearchParams();
  const returnTo = safeReturnPath(searchParams.get('returnTo') ?? '/');
  const navigate = useNavigate();
  const apiClient = useApiClient();
  const zalo = useZalo();
  const status = useSessionStore((state) => state.status);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState(null);

  const start = async (options) => {
    setPending(true);
    setOutcome(null);
    const result = await signInWithZalo(apiClient, zalo, options);
    setPending(false);
    if (result.ok && !result.accountLinkAvailable) navigate(returnTo, { replace: true });
    else setOutcome(result);
  };
  const retryCustomer = async () => {
    setPending(true);
    const result = await loadCustomer(apiClient);
    setPending(false);
    if (result.ok) navigate(returnTo, { replace: true });
    else setOutcome(result);
  };

  const continueLink = (
    <Link to={returnTo} replace className="button button--primary">
      Tiếp tục
    </Link>
  );
  let body;
  if (outcome?.ok) {
    // Backend ADR-049 D3, ADR-014: the phone belongs to another account. The buyer is signed in with Zalo and may link
    // it (a code to that account's phone) or go on as they are.
    const leave = () => navigate(returnTo, { replace: true });
    body = (
      <div className="sign-in__body">
        <p className="sign-in__notice" role="status">
          <Icon name="information-outline" />
          <span>Bạn đã đăng nhập bằng Zalo.</span>
        </p>
        <IdentityLink
          onRequestCode={() => requestIdentityLink(apiClient, zalo)}
          onComplete={(input) => completeIdentityLink(apiClient, zalo, input)}
          onSignInAgain={() => signInAfterLink(apiClient, zalo)}
          onSkip={leave}
          onDone={leave}
        />
      </div>
    );
  } else if (outcome && EXPLAINED[outcome.problem]) {
    const explained = EXPLAINED[outcome.problem];
    body = (
      <EmptyState
        icon="alert-circle-outline"
        title={explained.title}
        description={explained.description}
        action={
          <div className="sign-in__actions">
            {explained.retry && (
              <button type="button" className="button button--primary" onClick={() => start()} disabled={pending}>
                Thử lại
              </button>
            )}
            {explained.skipPhone && (
              <button type="button" className="button button--secondary" onClick={() => start({ phone: 'skip' })} disabled={pending}>
                Tiếp tục không chia sẻ số điện thoại
              </button>
            )}
            {!explained.retry && (
              <Link to="/" className="button button--secondary">
                Về trang chủ
              </Link>
            )}
          </div>
        }
      />
    );
  } else if (outcome) {
    // `customer-failed` keeps the session and retries the customer call; anything else starts over.
    body = <ErrorState error={outcome.error} onRetry={outcome.problem === SignInProblem.CUSTOMER_FAILED ? retryCustomer : () => start()} />;
  } else if (status === SessionStatus.SIGNED_IN) {
    body = <EmptyState icon="check-circle-outline" title="Bạn đã đăng nhập" action={continueLink} />;
  } else {
    body = (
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
        <p>Đăng nhập bằng tài khoản Zalo để đặt món và theo dõi đơn hàng.</p>
        <p className="sign-in__hint">Lần đầu đăng nhập trên máy này, Zalo sẽ hỏi bạn có muốn chia sẻ số điện thoại không. Bạn có thể bỏ qua.</p>
        <button type="button" className="button button--primary sign-in__button" onClick={() => start()} disabled={pending}>
          <Icon name={pending ? 'loading' : 'account-circle-outline'} className={pending ? 'mdi-spin' : undefined} />
          {pending ? 'Đang đăng nhập…' : 'Tiếp tục với Zalo'}
        </button>
      </div>
    );
  }

  return (
    <section className="page sign-in" aria-labelledby="sign-in-title">
      <h1 id="sign-in-title" className="page__title">
        Đăng nhập
      </h1>
      {body}
    </section>
  );
}
