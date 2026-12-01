// Cart building blocks (Storefront SAD §4 J4, §6; ADR-001 D5, D6; ADR-005). Presentational: the apps own the
// queries and mutations (shared-logic useCart, useAddToCart, useCartLineActions) and pass values and
// callbacks in. Every amount comes from the latest backend read; nothing here adds prices up.
import { formatVnd, isStallNotOperating } from '@mnd-market/shared-logic';
import { useId, useState } from 'react';
import { Icon } from './Icon.jsx';
import { EmptyState, ErrorState, LoadingState, errorCopy } from './states.jsx';

/** The ADR-001 D6 dialog, for useConfirm(): Keep (the safe, focused action) or start a new cart. */
export function stallSwitchConfirmOptions({ currentStallName, targetStallName }) {
  return {
    title: currentStallName ? `Giỏ hàng đang có món của ${currentStallName}` : 'Giỏ hàng đang có món của gian hàng khác',
    description: `Mỗi giỏ hàng chỉ gồm món của một gian hàng. Tạo giỏ hàng mới cho ${targetStallName} sẽ bỏ giỏ hàng hiện tại.`,
    cancelLabel: 'Giữ giỏ hàng hiện tại',
    confirmLabel: 'Tạo giỏ hàng mới',
    destructive: true,
  };
}

/** Cart refusals by reason first (backend E07-T19; our R21), then by error kind. */
export function cartErrorCopy(error) {
  if (isStallNotOperating(error)) {
    return { title: 'Gian hàng chưa mở bán', description: 'Bạn có thể đặt món trong giờ mở cửa của gian hàng.', retry: false };
  }
  return errorCopy(error);
}

/**
 * The add control on a stall's listing card (ADR-005 D4): one button for a single variant, or a variant
 * choice and the button. Nothing when the product has no orderable variant.
 */
export function AddToCart({ listing, onAdd, disabled = false, pending = false }) {
  const selectId = useId();
  const [variantId, setVariantId] = useState(listing.variants[0]?.id ?? '');
  if (listing.variants.length === 0) return null;
  const label = pending ? 'Đang thêm…' : 'Thêm';
  return (
    <div className="add-to-cart">
      {listing.variants.length > 1 && (
        <>
          <label htmlFor={selectId} className="visually-hidden">
            {`Chọn loại ${listing.title}`}
          </label>
          <select id={selectId} className="add-to-cart__select" value={variantId} onChange={(event) => setVariantId(event.target.value)} disabled={disabled || pending}>
            {listing.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {`${v.title || 'Mặc định'} · ${formatVnd(v.price)}`}
              </option>
            ))}
          </select>
        </>
      )}
      <button
        type="button"
        className="button button--primary add-to-cart__button"
        aria-label={`Thêm ${listing.title} vào giỏ`}
        onClick={() => onAdd(variantId)}
        disabled={disabled || pending}
      >
        <Icon name={pending ? 'loading' : 'plus'} className={pending ? 'mdi-spin' : undefined} />
        {label}
      </button>
    </div>
  );
}

function CartLine({ line, onQuantity, onRemove, busy, readOnly }) {
  const name = line.variantTitle ? `${line.title} (${line.variantTitle})` : line.title;
  return (
    <li className="cart-line">
      <div className="cart-line__body">
        <h3 className="cart-line__title">{line.title}</h3>
        {line.variantTitle && <p className="cart-line__variant">{line.variantTitle}</p>}
        {line.unitPrice !== null && <p className="cart-line__price">{formatVnd(line.unitPrice)}</p>}
      </div>
      <div className="cart-line__controls">
        <div className="stepper" role="group" aria-label={`Số lượng ${name}`}>
          <button type="button" className="stepper__button" aria-label={`Giảm số lượng ${name}`} onClick={() => onQuantity(line.id, line.quantity - 1)} disabled={busy || readOnly}>
            <Icon name="minus" />
          </button>
          <output className="stepper__value" aria-live="polite">
            {line.quantity}
          </output>
          <button type="button" className="stepper__button" aria-label={`Tăng số lượng ${name}`} onClick={() => onQuantity(line.id, line.quantity + 1)} disabled={busy || readOnly}>
            <Icon name="plus" />
          </button>
        </div>
        <button type="button" className="cart-line__remove" aria-label={`Xoá ${name} khỏi giỏ`} onClick={() => onRemove(line.id)} disabled={busy || readOnly}>
          <Icon name="delete-outline" />
        </button>
      </div>
    </li>
  );
}

/**
 * The current stall's cart: lines with quantity steppers and removal, then the backend's totals. With an
 * error and an earlier read (offline), the cart stays visible and read-only (ADR-005 D7).
 */
export function CartView({ cart, isLoading, error, onRetry, onQuantity, onRemove, pendingLineId, actionError }) {
  if (isLoading) return <LoadingState label="Đang tải giỏ hàng…" />;
  if (!cart) {
    if (error) return <ErrorState error={error} onRetry={onRetry} />;
    return <EmptyState icon="cart-outline" title="Giỏ hàng trống" description="Chọn món ở một gian hàng để bắt đầu." />;
  }
  if (cart.items.length === 0) return <EmptyState icon="cart-outline" title="Giỏ hàng trống" description="Chọn món ở một gian hàng để bắt đầu." />;
  const readOnly = Boolean(error);
  const failure = actionError ? cartErrorCopy(actionError) : null;
  return (
    <div className="cart-view">
      {error && <ErrorState error={error} onRetry={onRetry} />}
      {failure && <ErrorState error={actionError} title={failure.title} description={failure.description} />}
      <ul className="cart-lines" aria-label="Món trong giỏ">
        {cart.items.map((line) => (
          <CartLine key={line.id} line={line} onQuantity={onQuantity} onRemove={onRemove} busy={pendingLineId === line.id} readOnly={readOnly} />
        ))}
      </ul>
      <dl className="cart-totals">
        {cart.totals.subtotal !== null && (
          <div className="cart-totals__row">
            <dt>Tạm tính</dt>
            <dd>{formatVnd(cart.totals.subtotal)}</dd>
          </div>
        )}
        {cart.totals.total !== null && (
          <div className="cart-totals__row cart-totals__row--total">
            <dt>Tổng cộng</dt>
            <dd>{formatVnd(cart.totals.total)}</dd>
          </div>
        )}
      </dl>
      {cart.totals.incompleteReasons.some((reason) => reason !== 'fulfillment_missing') && <p className="cart-view__note">Tổng tiền sẽ được cập nhật trước khi đặt hàng.</p>}
    </div>
  );
}
