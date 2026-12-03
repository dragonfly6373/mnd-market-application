// The promotion-code field on the cart and checkout summary (ADR-021; backend ADR-081). Presentational: the apps pass
// the state of shared-logic `usePromotionCode`. States: no code, applied (with remove), and dropped (the backend stopped
// applying the kept code after a recalculation: "Kiểm tra lại" asks again for the reason). The typed code lives in this
// component's state only; it is never logged or stored.
import { DROPPED_COPY, PROMOTION_CODE_MAX_LENGTH } from '@mnd-market/shared-logic';
import { useId, useState } from 'react';

/**
 * @param {object} props
 * @param {string|null} props.code the code the client kept from the last `PUT` answer
 * @param {'none'|'applied'|'dropped'} props.state
 * @param {boolean} [props.pending] a request is running
 * @param {string|null} [props.error] the buyer text of the last refusal
 * @param {(value: string) => Promise<boolean>} props.onApply
 * @param {() => Promise<boolean>} props.onRemove
 * @param {() => Promise<boolean>} props.onRecheck
 * @param {string} [props.initialValue] pre-fills the field (a code the buyer carried over)
 */
export function PromotionCode({ code, state, pending = false, error = null, onApply, onRemove, onRecheck, initialValue = '' }) {
  const inputId = useId();
  const [value, setValue] = useState(initialValue);
  const submit = async (event) => {
    event.preventDefault();
    if (await onApply(value)) setValue('');
  };
  return (
    <div className="promotion-code" role="group" aria-label="Mã giảm giá">
      {state === 'applied' && (
        <p className="promotion-code__status" role="status">
          Đã áp dụng mã <code>{code}</code>
        </p>
      )}
      {state === 'dropped' && (
        <p className="promotion-code__status" role="status">
          {DROPPED_COPY} (<code>{code}</code>)
        </p>
      )}
      <form className="promotion-code__form" onSubmit={submit} noValidate>
        <label htmlFor={inputId} className="field__label">
          {state === 'none' ? 'Mã giảm giá' : 'Dùng mã khác'}
        </label>
        <div className="promotion-code__row">
          <input
            id={inputId}
            className="field__input"
            type="text"
            value={value}
            maxLength={PROMOTION_CODE_MAX_LENGTH + 16}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(event) => setValue(event.target.value)}
            disabled={pending}
            aria-invalid={error ? 'true' : undefined}
          />
          <button type="submit" className="button button--secondary" disabled={pending}>
            {pending ? 'Đang kiểm tra…' : 'Áp dụng'}
          </button>
        </div>
        <p className="promotion-code__hint">Mã dùng một lần sẽ hết hiệu lực sau khi bạn đặt hàng.</p>
      </form>
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
      {state !== 'none' && (
        <div className="promotion-code__actions">
          {state === 'dropped' && (
            <button type="button" className="button button--secondary" onClick={onRecheck} disabled={pending}>
              Kiểm tra lại
            </button>
          )}
          <button type="button" className="button button--secondary" onClick={onRemove} disabled={pending}>
            Bỏ mã
          </button>
        </div>
      )}
    </div>
  );
}
