// The wallet-credit control on the checkout summary (ADR-031). Presentational: the apps pass the state of shared-logic
// `useWalletCredit` (and, from E11-T02, the balance). A signed-in buyer types a whole VND amount and applies it; the field
// opens with the suggested amount (ADR-031 D4, ASSUMPTION) but nothing is applied until "Áp dụng". Reuses the promotion
// field's layout classes (tokens only). The typed amount lives in this component's state only.
import { formatVnd } from '@mnd-market/shared-logic';
import { useId, useState } from 'react';

/**
 * @param {object} props
 * @param {number} props.credit the credit applied now (0 when none)
 * @param {number} [props.suggested] the amount the field opens with (0 = empty)
 * @param {number|null} [props.balance] the available balance, when known (null = unknown, nothing shown)
 * @param {boolean} [props.pending]
 * @param {string|null} [props.error] the buyer text of the last refusal
 * @param {import('react').ReactNode} [props.notice] extra guidance (for example after a lapsed hold)
 * @param {(value: string) => Promise<boolean>} props.onApply
 * @param {() => Promise<boolean>} props.onRemove
 */
export function WalletCredit({ credit, suggested = 0, balance = null, pending = false, error = null, notice = null, onApply, onRemove }) {
  const inputId = useId();
  const [typed, setTyped] = useState(null);
  const value = typed ?? (suggested > 0 ? String(suggested) : '');
  const submit = async (event) => {
    event.preventDefault();
    if (await onApply(value)) setTyped(null);
  };
  return (
    <div className="promotion-code wallet-credit" role="group" aria-label="Số dư ví">
      {balance !== null && (
        <p className="promotion-code__status" data-testid="wallet-balance">
          Số dư khả dụng: <strong>{formatVnd(balance)}</strong>
        </p>
      )}
      {credit > 0 && (
        <p className="promotion-code__status" role="status">
          Đã dùng số dư ví <strong>{formatVnd(credit)}</strong>
        </p>
      )}
      {notice}
      <form className="promotion-code__form" onSubmit={submit} noValidate>
        <label htmlFor={inputId} className="field__label">
          {credit > 0 ? 'Đổi số tiền dùng từ ví' : 'Dùng số dư ví (đồng)'}
        </label>
        <div className="promotion-code__row">
          <input
            id={inputId}
            className="field__input"
            type="text"
            inputMode="numeric"
            value={value}
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
            disabled={pending}
            aria-invalid={error ? 'true' : undefined}
          />
          <button type="submit" className="button button--secondary" disabled={pending}>
            {pending ? 'Đang kiểm tra…' : 'Áp dụng'}
          </button>
        </div>
        <p className="promotion-code__hint">Số dư được giữ 15 phút khi bạn thanh toán.</p>
      </form>
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
      {credit > 0 && (
        <div className="promotion-code__actions">
          <button type="button" className="button button--secondary" onClick={onRemove} disabled={pending}>
            Bỏ số dư
          </button>
        </div>
      )}
    </div>
  );
}
