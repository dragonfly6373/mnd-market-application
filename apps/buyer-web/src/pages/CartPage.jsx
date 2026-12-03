// The buyer's carts, one card per stall (Storefront SAD §4 J4, §5.1; ADR-005 D3, D7, D8; ADR-025 D4, user decision
// 2026-12-03 (decision 24), M1 = M-A). Each card has its own lines, its own backend totals and its own "Đặt hàng":
// every stall is a separate order with one payee. Lines and totals come from the backend read after every change.
import { stallPath, useAllCarts, useCartLineActions, useCartStore, usePromotionCode, useStall } from '@mnd-market/shared-logic';
import { CartView, PromotionCode } from '@mnd-market/ui';
import { Link, useNavigate } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';

export function CartPage() {
  usePageTitle('Giỏ hàng');
  const { carts } = useAllCarts();
  return (
    <section className="page cart-page" aria-labelledby="cart-title">
      <h1 id="cart-title" className="page__title">
        Giỏ hàng
      </h1>
      {carts.length === 0 ? (
        <CartView cart={null} />
      ) : (
        carts.map((cart) => <StallCartCard key={cart.stallId} cart={cart} />)
      )}
    </section>
  );
}

function StallCartCard({ cart }) {
  const stall = useStall(cart.stallId);
  const titleId = `cart-card-${cart.stallId}`;
  return (
    <section className="cart-card" aria-labelledby={titleId}>
      <h2 id={titleId} className="cart-card__title">
        {stall.data ? <Link to={stallPath(stall.data.id)}>{stall.data.name}</Link> : 'Gian hàng'}
      </h2>
      <CartLines cart={cart} />
    </section>
  );
}

function CartLines({ cart }) {
  const actions = useCartLineActions(cart.entry);
  const navigate = useNavigate();
  const promotion = usePromotionCode(cart.entry, cart.data ?? null);
  // "Chọn lại giờ" (ADR-017 D5): release the held slot, then choose another on the stall's page; the line stays if the removal fails.
  const reselect = async (line) => {
    if (await actions.remove(line.id)) navigate(stallPath(cart.stallId));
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
      {cart.data?.items.length > 0 && !cart.error && <PromotionCode code={promotion.code} state={promotion.state} reason={promotion.reason} pending={promotion.pending} error={promotion.error} onApply={promotion.apply} onRemove={promotion.remove} initialValue={promotion.prefill ?? ''} />}
      {cart.data?.items.length > 0 && !cart.error && (
        // Checkout reads the current stall's cart: the card's stall becomes current first (ADR-025 D4).
        <Link to="/checkout" className="button button--primary cart-page__checkout" onClick={() => useCartStore.getState().selectStall(cart.stallId)}>
          Đặt hàng
        </Link>
      )}
    </>
  );
}
