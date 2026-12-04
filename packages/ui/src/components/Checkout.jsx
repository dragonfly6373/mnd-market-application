// The checkout form (Storefront SAD §4 J5; ADR-006 D1, D3, D8). Presentational: the app's checkout page owns
// the cart read and the calls (shared-logic useCheckout) and passes values, errors, and callbacks in. The
// address and note it holds are the buyer's personal data: kept in this form's state only, never stored.
import { ADDRESS_MAX_LENGTH, NOTE_MAX_LENGTH, PaymentMethod, formatVnd } from '@mnd-market/shared-logic';
import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';

const PAYMENT_COPY = {
  [PaymentMethod.COD]: { label: 'Tiền mặt khi nhận hàng', hint: 'Trả tiền cho gian hàng khi nhận món.' },
  [PaymentMethod.VIETQR]: { label: 'Chuyển khoản VietQR', hint: 'Mã QR hiện sau khi đặt hàng; gian hàng xác nhận khi nhận được tiền.' },
};

// Fields in screen order, so the first invalid one is focused after a failed submit (a radio group by its first choice).
const FIELD_TARGETS = [
  ['mode', 'input[name="mode"]'],
  ['address.block', '[data-field="address.block"]'],
  ['address.unit', '[data-field="address.unit"]'],
  ['note', '[data-field="note"]'],
  ['providerId', 'input[name="paymentMethod"]'],
];

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} className="field__error">
      <Icon name="alert-circle-outline" />
      <span>{message}</span>
    </p>
  );
}

const DELIVERY_HINT = 'Gian hàng giao đến căn hộ của bạn trong khu.';
/** The fee is shown only after the buyer picks delivery and the cart has it (backend ADR-093); 0 reads "Miễn phí". */
const deliveryHint = (fee) => (fee === null ? DELIVERY_HINT : `${DELIVERY_HINT} Phí giao hàng: ${fee > 0 ? formatVnd(fee) : 'Miễn phí'}.`);

function Choice({ name, value, checked, onChange, label, hint, disabled }) {
  const id = useId();
  const hintId = useId();
  // The label names the choice; the hint describes it (screen readers read it after the name).
  return (
    <div className="choice">
      <input id={id} type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} disabled={disabled} aria-describedby={hint ? hintId : undefined} />
      <span className="choice__text">
        <label htmlFor={id} className="choice__label">
          {label}
        </label>
        {hint && (
          <span id={hintId} className="choice__hint">
            {hint}
          </span>
        )}
      </span>
    </div>
  );
}

/**
 * @param {object} props
 * @param {{ name: string, locationLabel: string, fulfillmentModes: string[] }} props.stall
 * @param {{ mode?: string, block?: string, unit?: string, note?: string, paymentMethod?: string }} [props.initial]
 * @param {string[]} props.paymentMethods offered provider IDs, in order; with none, the form cannot be submitted (ADR-011 D1)
 * @param {(method: string) => void} [props.onPaymentChange] told when the buyer picks a payment method, so the page can keep it across a cart round trip
 * @param {(values: { mode, block, unit, note, paymentMethod }) => void} props.onSubmit
 * @param {Record<string, string>} [props.fieldErrors] by backend field path
 * @param {boolean} [props.pending]
 * @param {import('react').ReactNode} [props.notice] shown above the submit button
 * @param {number|null} [props.deliveryFee] the stall's self-delivery fee once the cart has it saved (backend ADR-093); null while unknown
 * @param {boolean} [props.fullCredit] wallet credit covers the whole total: no payment step, the order is placed from the wallet (ADR-031 D8)
 */
export function CheckoutForm({ stall, initial = {}, paymentMethods, onSubmit, fieldErrors = {}, pending = false, notice, fullCredit = false, deliveryFee = null, onPaymentChange }) {
  const ids = { block: useId(), unit: useId(), note: useId(), errors: useId() };
  const single = stall.fulfillmentModes.length === 1 ? stall.fulfillmentModes[0] : '';
  const [values, setValues] = useState({
    mode: initial.mode ?? single,
    block: initial.block ?? '',
    unit: initial.unit ?? '',
    note: initial.note ?? '',
    paymentMethod: paymentMethods.includes(initial.paymentMethod) ? initial.paymentMethod : '',
  });
  const set = (field) => (value) => setValues((current) => ({ ...current, [field]: value }));
  const formRef = useRef(null);

  useEffect(() => {
    const first = FIELD_TARGETS.find(([field]) => fieldErrors[field]);
    if (first) formRef.current?.querySelector(first[1])?.focus();
  }, [fieldErrors]);

  const errorId = (field) => (fieldErrors[field] ? `${ids.errors}-${field.replace('.', '-')}` : undefined);
  const delivery = values.mode === 'SELF_DELIVERY';

  return (
    <form
      ref={formRef}
      className="checkout-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) onSubmit(values);
      }}
    >
      <fieldset className="checkout-form__group" aria-describedby={errorId('mode')}>
        <legend className="checkout-form__legend">Cách nhận món</legend>
        {stall.fulfillmentModes.includes('SELF_DELIVERY') && (
          <Choice name="mode" value="SELF_DELIVERY" checked={values.mode === 'SELF_DELIVERY'} onChange={set('mode')} label="Giao tận nơi" hint={deliveryHint(values.mode === 'SELF_DELIVERY' ? deliveryFee : null)} disabled={pending} />
        )}
        {stall.fulfillmentModes.includes('PICKUP') && (
          <Choice name="mode" value="PICKUP" checked={values.mode === 'PICKUP'} onChange={set('mode')} label="Tự đến lấy" hint={stall.locationLabel ? `Tại ${stall.locationLabel}` : undefined} disabled={pending} />
        )}
        <FieldError id={errorId('mode')} message={fieldErrors.mode} />
      </fieldset>

      {delivery && (
        <fieldset className="checkout-form__group">
          <legend className="checkout-form__legend">Địa chỉ trong khu</legend>
          <div className="field">
            <label htmlFor={ids.block} className="field__label">
              Block hoặc toà nhà
            </label>
            <input id={ids.block} data-field="address.block" className="field__input" maxLength={ADDRESS_MAX_LENGTH} value={values.block} onChange={(e) => set('block')(e.target.value)} autoComplete="off" required aria-invalid={Boolean(fieldErrors['address.block'])} aria-describedby={errorId('address.block')} disabled={pending} />
            <FieldError id={errorId('address.block')} message={fieldErrors['address.block']} />
          </div>
          <div className="field">
            <label htmlFor={ids.unit} className="field__label">
              Số căn hộ
            </label>
            <input id={ids.unit} data-field="address.unit" className="field__input" maxLength={ADDRESS_MAX_LENGTH} value={values.unit} onChange={(e) => set('unit')(e.target.value)} autoComplete="off" required aria-invalid={Boolean(fieldErrors['address.unit'])} aria-describedby={errorId('address.unit')} disabled={pending} />
            <FieldError id={errorId('address.unit')} message={fieldErrors['address.unit']} />
          </div>
        </fieldset>
      )}

      <div className="field">
        <label htmlFor={ids.note} className="field__label">
          Ghi chú cho gian hàng (không bắt buộc)
        </label>
        <textarea id={ids.note} data-field="note" className="field__input field__input--area" rows={3} maxLength={NOTE_MAX_LENGTH} value={values.note} onChange={(e) => set('note')(e.target.value)} aria-invalid={Boolean(fieldErrors.note)} aria-describedby={errorId('note')} disabled={pending} />
        <FieldError id={errorId('note')} message={fieldErrors.note} />
      </div>

      {fullCredit && (
        <p className="checkout-form__covered" role="status" data-testid="full-credit">
          Số dư ví đã trả đủ cho đơn này, bạn không cần chọn cách thanh toán.
        </p>
      )}
      {!fullCredit && (
      <fieldset className="checkout-form__group" aria-describedby={errorId('providerId')}>
        <legend className="checkout-form__legend">Thanh toán</legend>
        {paymentMethods.length === 0 && <p className="checkout-form__unavailable">Gian hàng chưa nhận thanh toán lúc này. Vui lòng quay lại sau.</p>}
        {paymentMethods.map((method) => (
          <Choice key={method} name="paymentMethod" value={method} checked={values.paymentMethod === method} onChange={(value) => { set('paymentMethod')(value); onPaymentChange?.(value); }} label={PAYMENT_COPY[method]?.label ?? method} hint={PAYMENT_COPY[method]?.hint} disabled={pending} />
        ))}
        <FieldError id={errorId('providerId')} message={fieldErrors.providerId} />
      </fieldset>
      )}

      {notice}
      <button type="submit" className={`button button--primary checkout-form__submit${!fullCredit && paymentMethods.length === 0 ? ' checkout-form__submit--unavailable' : ''}`} disabled={pending || (!fullCredit && paymentMethods.length === 0)}>
        {pending && <Icon name="loading" className="mdi-spin" />}
        {pending ? 'Đang đặt hàng…' : fullCredit ? 'Đặt hàng bằng số dư ví' : 'Đặt hàng'}
      </button>
    </form>
  );
}
