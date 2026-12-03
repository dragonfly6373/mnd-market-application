// The current stall's cart (Storefront SAD §4 J4; ADR-005 D3, D7, D8). Lines and totals come from the backend
// read after every change; "Đặt hàng" opens checkout (E02-T06, ADR-006 D1).
import { stallPath, useCart, useCartLineActions, usePromotionCode, useStall } from '@mnd-market/shared-logic';
import { CartView, PromotionCode } from '@mnd-market/ui';
import { Link, useNavigate } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';

export function CartPage() {
  usePageTitle('Giỏ hàng');
  const cart = useCart();
  const stall = useStall(cart.stallId);
  return (
    <section className="page cart-page" aria-labelledby="cart-title">
      <div>
        <h1 id="cart-title" className="page__title">
          Giỏ hàng
        </h1>
        {stall.data && cart.entry && (
          <p className="page__eyebrow">
            Món của <Link to={stallPath(stall.data.id)}>{stall.data.name}</Link>
          </p>
        )}
      </div>
      {cart.entry ? <CartLines cart={cart} /> : <CartView cart={null} />}
    </section>
  );
}

function CartLines({ cart }) {
  const actions = useCartLineActions(cart.entry);
  const navigate = useNavigate();
  const promotion = usePromotionCode(cart.entry, cart.data ?? null);
  // "Chọn lại giờ" (ADR-017 D5): release the held slot, then choose another on the stall's page; the line stays if the removal fails.
  const reselect = async (line) => {
    if (cart.stallId && (await actions.remove(line.id))) navigate(stallPath(cart.stallId));
  };
  return (
    <>
      <CartView
        cart={cart.data ?? null}
        isLoading={cart.isPending}
        error={cart.error}
        onRetry={() => cart.refetch()}
        onQuantity={actions.setQuantity}
        onRemove={actions.remove}
        onReselect={reselect}
        pendingLineId={actions.pendingLineId}
        actionError={actions.error}
      />
      {cart.data?.items.length > 0 && !cart.error && <PromotionCode code={promotion.code} state={promotion.state} pending={promotion.pending} error={promotion.error} onApply={promotion.apply} onRemove={promotion.remove} onRecheck={promotion.recheck} initialValue={promotion.prefill ?? ''} />}
      {cart.data?.items.length > 0 && !cart.error && (
        <Link to="/checkout" className="button button--primary cart-page__checkout">
          Đặt hàng
        </Link>
      )}
    </>
  );
}
