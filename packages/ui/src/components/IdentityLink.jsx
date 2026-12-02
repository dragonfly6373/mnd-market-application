// Linking a Zalo sign-in to the account that holds the buyer's phone (ADR-014; Storefront SAD §4 J8). Presentational: the
// app passes the three actions and decides what happens next. Nothing here is stored or logged: the code lives in the
// input only until it is sent. The `problem` strings are shared-logic's IdentityLinkProblem values (this package does not
// import it, ADR-002).
import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';

export const CODE_LENGTH = 6;
/** The backend's limits (ADR-014 D5, D6): three wrong codes kill the challenge; one request a minute. */
export const MAX_WRONG_CODES = 3;
export const RESEND_AFTER_MS = 60 * 1000;

const SESSION_NOTE = 'Bạn vẫn đăng nhập bằng Zalo.';
/** `final`: trying again cannot help, so only "Tiếp tục" is offered. */
const PROBLEM_COPY = {
  unavailable: { text: 'Chỉ liên kết được khi mở MND Market trong Zalo.', final: true },
  'phone-declined': { text: 'Cần bạn đồng ý chia sẻ số điện thoại với Zalo để gửi mã. Bạn có thể thử lại.' },
  'phone-invalid': { text: 'Mã xác nhận của Zalo đã hết hạn hoặc không hợp lệ. Vui lòng thử lại.' },
  'session-ended': { text: 'Phiên đăng nhập đã hết hạn. Hệ thống sẽ đăng nhập lại cho bạn, sau đó hãy thử liên kết lần nữa.', final: true },
  disabled: { text: 'Tính năng liên kết tài khoản chưa sẵn sàng. Vui lòng thử lại sau.', final: true },
  'holds-role': { text: 'Tài khoản Zalo này đang dùng cho công việc quản lý nên không thể liên kết.', final: true },
  'not-zalo-only': { text: 'Chỉ liên kết được tài khoản đăng nhập bằng Zalo.', final: true },
  'no-holder': { text: 'Số điện thoại này hiện không còn gắn với tài khoản nào để liên kết.', final: true },
  'target-linked': { text: 'Tài khoản MND Market này đã liên kết với một tài khoản Zalo khác nên không thể liên kết thêm.', final: true },
  'phone-changed': { text: 'Số điện thoại của tài khoản đã thay đổi. Vui lòng thử liên kết lại từ đầu.', final: true },
  'target-unavailable': { text: 'Tài khoản MND Market này không còn khả dụng để liên kết.', final: true },
  'code-used': { text: 'Mã này đã được dùng. Vui lòng gửi mã mới.', needsNewCode: true },
  conflict: { text: 'Không thể liên kết lúc này. Bạn có thể tiếp tục với tài khoản Zalo hiện tại.', final: true },
  'too-many': { text: 'Bạn đã yêu cầu mã quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.' },
  'service-unavailable': { text: 'Chưa gửi được mã xác nhận. Vui lòng thử lại sau ít phút.' },
  'code-expired': { text: 'Mã đã hết hạn. Vui lòng gửi mã mới.', needsNewCode: true },
  failed: { text: 'Chưa liên kết được. Vui lòng thử lại.' },
};
const copyFor = (problem) => PROBLEM_COPY[problem] ?? PROBLEM_COPY.failed;

const SIGN_IN_AGAIN_COPY = {
  'verification-required': 'Cần đồng ý chia sẻ số điện thoại với Zalo để đăng nhập lại.',
  'zalo-unavailable': 'Zalo chưa phản hồi. Vui lòng thử lại sau ít phút.',
};

/**
 * The offer, the code screen, and the "sign in again" step.
 * @param {object} props
 * @param {() => Promise<{ok: true, challengeId: string, maskedPhone: string, expiresAt: number} | {ok: false, problem: string}>} props.onRequestCode
 *   asks for a code (a fresh phone consent included); `expiresAt` is epoch ms
 * @param {(input: {challengeId: string, code: string}) => Promise<{ok: true, signedIn: boolean, signInProblem?: string} | {ok: false, problem: string}>} props.onComplete
 * @param {() => Promise<{ok: boolean, problem?: string}>} props.onSignInAgain after a link whose sign-in failed
 * @param {() => void} props.onSkip leave, staying signed in as the Zalo-only identity ("Để sau", "Tiếp tục")
 * @param {() => void} props.onDone leave after the buyer is signed in as the existing account
 * @param {() => number} [props.now] the clock, for tests
 */
export function IdentityLink({ onRequestCode, onComplete, onSignInAgain, onSkip, onDone, now = Date.now }) {
  const [step, setStep] = useState('offer'); // offer | code | signin
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState(null);
  const [challenge, setChallenge] = useState(null); // { challengeId, maskedPhone, expiresAt, requestedAt }
  const [wrongCodes, setWrongCodes] = useState(0);
  const [needsNewCode, setNeedsNewCode] = useState(false);
  const [code, setCode] = useState('');
  const [signInProblem, setSignInProblem] = useState(null);
  const [tick, setTick] = useState(now());
  const codeId = useId();
  const errorId = useId();
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  useEffect(() => {
    if (step !== 'code') return undefined;
    const timer = setInterval(() => setTick(now()), 1000);
    return () => clearInterval(timer);
  }, [step, now]);

  const request = async () => {
    setPending(true);
    setProblem(null);
    const result = await onRequestCode();
    if (!mounted.current) return;
    setPending(false);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    const at = now();
    setChallenge({ challengeId: result.challengeId, maskedPhone: result.maskedPhone, expiresAt: result.expiresAt, requestedAt: at });
    setTick(at);
    setWrongCodes(0);
    setNeedsNewCode(false);
    setCode('');
    setStep('code');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) {
      setProblem('code-format');
      return;
    }
    setPending(true);
    setProblem(null);
    const result = await onComplete({ challengeId: challenge.challengeId, code });
    if (!mounted.current) return;
    setPending(false);
    if (result.ok) {
      if (result.signedIn) onDone();
      else {
        setSignInProblem(result.signInProblem ?? null);
        setStep('signin');
      }
      return;
    }
    setCode('');
    if (result.problem === 'code-wrong') {
      const count = wrongCodes + 1;
      setWrongCodes(count);
      if (count >= MAX_WRONG_CODES) setNeedsNewCode(true);
      setProblem('code-wrong');
      return;
    }
    if (copyFor(result.problem).needsNewCode) setNeedsNewCode(true);
    setProblem(result.problem);
  };

  const signInAgain = async () => {
    setPending(true);
    const result = await onSignInAgain();
    if (!mounted.current) return;
    setPending(false);
    if (result.ok) onDone();
    else setSignInProblem(result.problem ?? null);
  };

  const final = problem && copyFor(problem).final;
  const message = (() => {
    if (!problem) return null;
    if (problem === 'code-format') return `Nhập mã gồm ${CODE_LENGTH} chữ số.`;
    if (problem === 'code-wrong') return needsNewCode ? `Bạn đã nhập sai ${MAX_WRONG_CODES} lần. Vui lòng gửi mã mới.` : `Mã chưa đúng. Bạn còn ${MAX_WRONG_CODES - wrongCodes} lần thử.`;
    return copyFor(problem).text;
  })();
  const alert = message && (
    <p id={errorId} className="identity-link__error" role="alert">
      <Icon name="alert-circle-outline" />
      <span>
        {message} {problem !== 'session-ended' && SESSION_NOTE}
      </span>
    </p>
  );

  if (step === 'signin') {
    return (
      <div className="identity-link">
        <Icon name="check-circle-outline" className="identity-link__icon" />
        <h2 className="identity-link__title">Đã liên kết tài khoản</h2>
        <p className="identity-link__text">Tài khoản Zalo của bạn đã liên kết với tài khoản MND Market. Cần đăng nhập lại để tiếp tục.</p>
        {signInProblem && (
          <p className="identity-link__error" role="alert">
            <Icon name="alert-circle-outline" />
            <span>{SIGN_IN_AGAIN_COPY[signInProblem] ?? 'Chưa đăng nhập lại được. Vui lòng thử lại.'}</span>
          </p>
        )}
        <div className="identity-link__actions">
          <button type="button" className="button button--primary" onClick={signInAgain} disabled={pending}>
            {pending ? 'Đang đăng nhập…' : 'Đăng nhập lại'}
          </button>
        </div>
      </div>
    );
  }

  if (step === 'code') {
    const expired = needsNewCode || tick >= challenge.expiresAt;
    const waitSeconds = Math.max(0, Math.ceil((challenge.requestedAt + RESEND_AFTER_MS - tick) / 1000));
    return (
      <form className="identity-link" onSubmit={submit} noValidate>
        <Icon name="message-text-outline" className="identity-link__icon" />
        <h2 className="identity-link__title">Nhập mã xác nhận</h2>
        <p className="identity-link__text">
          Chúng tôi đã gửi mã gồm {CODE_LENGTH} chữ số đến số điện thoại <strong>{challenge.maskedPhone}</strong> của tài khoản MND Market.
        </p>
        <div className="field">
          <label htmlFor={codeId} className="field__label">
            Mã xác nhận
          </label>
          <input
            id={codeId}
            className="field__input identity-link__code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
            disabled={pending || expired || final}
            aria-invalid={problem === 'code-format' || problem === 'code-wrong'}
            aria-describedby={message ? errorId : undefined}
          />
        </div>
        {tick >= challenge.expiresAt && !problem && (
          <p className="identity-link__error" role="alert">
            <Icon name="alert-circle-outline" />
            <span>Mã đã hết hạn. Vui lòng gửi mã mới.</span>
          </p>
        )}
        {alert}
        <div className="identity-link__actions">
          {!final && !expired && (
            <button type="submit" className="button button--primary" disabled={pending || code.length !== CODE_LENGTH}>
              {pending ? 'Đang xác nhận…' : 'Xác nhận'}
            </button>
          )}
          {!final && (
            <button type="button" className={`button ${expired ? 'button--primary' : 'button--secondary'}`} onClick={request} disabled={pending || waitSeconds > 0}>
              {waitSeconds > 0 ? `Gửi lại mã sau ${waitSeconds} giây` : 'Gửi lại mã'}
            </button>
          )}
          <button type="button" className="button button--secondary" onClick={onSkip} disabled={pending}>
            {final ? 'Tiếp tục' : 'Để sau'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="identity-link">
      <Icon name="account-circle-outline" className="identity-link__icon" />
      <h2 className="identity-link__title">Liên kết với tài khoản MND Market của bạn</h2>
      <p className="identity-link__text">
        Số điện thoại này đã dùng cho một tài khoản MND Market. Liên kết để dùng chung đơn hàng và thông tin của tài khoản đó. Chúng tôi sẽ gửi mã xác nhận đến số điện thoại của tài khoản, và Zalo sẽ hỏi lại quyền chia sẻ số điện thoại.
      </p>
      {alert}
      <div className="identity-link__actions">
        {!final && (
          <button type="button" className="button button--primary" onClick={request} disabled={pending}>
            {pending ? 'Đang gửi mã…' : 'Gửi mã xác nhận'}
          </button>
        )}
        <button type="button" className="button button--secondary" onClick={onSkip} disabled={pending}>
          {final ? 'Tiếp tục' : 'Để sau'}
        </button>
      </div>
    </div>
  );
}
