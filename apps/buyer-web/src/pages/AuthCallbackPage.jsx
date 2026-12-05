// The sign-in redirect's return (ADR-004 D1, D3, D6). main.jsx has already taken `code` and `state` out of
// the address bar. Completes the redirect, then `POST /auth/login` and `POST /me/customer`
// (shared-logic completeSignIn), and returns to where the buyer started. Every other outcome is explained.
import { SignInProblem, completeIamSignIn, completeSignIn, loadCustomer, safeReturnPath, signInPath, useApiClient } from '@mnd-market/shared-logic';
import { EmptyState, ErrorState, LoadingState } from '@mnd-market/ui';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { useSignIn } from '../app/sign-in.js';

const EXPLAINED = {
  [SignInProblem.VERIFICATION_REQUIRED]: {
    title: 'Tài khoản này cần xác minh thêm',
    description: 'Tài khoản cần nhập mã gửi đến số điện thoại khi đăng nhập trên thiết bị mới. MND Market chưa hỗ trợ bước này, vui lòng đăng nhập bằng tài khoản khác.',
  },
  [SignInProblem.MFA_REQUIRED]: {
    title: 'Tài khoản này dùng xác thực hai lớp',
    description: 'MND Market chưa hỗ trợ nhập mã xác thực. Vui lòng đăng nhập bằng tài khoản khác.',
  },
  [SignInProblem.ACCOUNT_REFUSED]: {
    title: 'Không thể đăng nhập bằng tài khoản này',
    description: 'Tài khoản không dùng được ở MND Market. Vui lòng thử tài khoản khác.',
  },
  [SignInProblem.FAILED]: {
    title: 'Đăng nhập chưa hoàn tất',
    description: 'Có thể bạn đã huỷ đăng nhập hoặc phiên đăng nhập đã quá hạn. Vui lòng thử lại.',
  },
};

export function AuthCallbackPage() {
  usePageTitle('Đăng nhập');
  const apiClient = useApiClient();
  const navigate = useNavigate();
  const signIn = useSignIn();
  const [outcome, setOutcome] = useState({ problem: null, error: null, returnTo: '/' });
  const [busy, setBusy] = useState(true);
  const started = useRef(false);

  const finish = (result, returnTo) => {
    if (result.ok) navigate(returnTo, { replace: true });
    else {
      setOutcome({ problem: result.problem, error: result.error ?? null, returnTo });
      setBusy(false);
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    signIn
      .completeCallback()
      .then(
        async ({ idToken, accessToken, refreshToken, expiresIn, returnTo }) => {
          const result = await (signIn.iamAccessToken ? completeIamSignIn(apiClient, { accessToken }) : completeSignIn(apiClient, { idToken }));
          // IAM path: the refresh token goes to the in-memory renewal only (ADR-036 D3), never to storage.
          if (signIn.iamAccessToken && signIn.renewal) signIn.renewal.start({ accessToken, refreshToken, expiresIn });
          finish(result, safeReturnPath(returnTo));
        },
        () => finish({ ok: false, problem: SignInProblem.FAILED }, '/'),
      );
    // Runs once per page load: the redirect's response can be used only once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const retryCustomer = async () => {
    setBusy(true);
    finish(await loadCustomer(apiClient), outcome.returnTo);
  };

  if (busy) return <LoadingState label="Đang đăng nhập…" />;
  const explained = EXPLAINED[outcome.problem];
  return (
    <section className="page" aria-labelledby="callback-title">
      <h1 id="callback-title" className="page__title">
        Đăng nhập
      </h1>
      {outcome.problem === SignInProblem.CUSTOMER_FAILED || (outcome.problem === SignInProblem.FAILED && outcome.error) ? (
        <ErrorState error={outcome.error} onRetry={outcome.problem === SignInProblem.CUSTOMER_FAILED ? retryCustomer : () => navigate(signInPath(outcome.returnTo))} />
      ) : (
        <EmptyState
          icon="alert-circle-outline"
          title={explained.title}
          description={explained.description}
          action={
            <>
              <Link to={signInPath(outcome.returnTo)} className="button button--primary">
                Thử lại
              </Link>
              <Link to="/" className="button button--secondary">
                Về trang chủ
              </Link>
            </>
          }
        />
      )}
    </section>
  );
}
