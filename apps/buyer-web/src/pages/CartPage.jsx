// The current stall's cart (Storefront SAD §4 J4; ADR-005 D3, D7, D8). Lines and totals come from the backend
// read after every change; checkout comes with E02-T06.
import { stallPath, useCart, useCartLineActions, useStall } from '@mnd-market/shared-logic';
import { CartView } from '@mnd-market/ui';
import { Link } from 'react-router';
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
  return (
    <CartView
      cart={cart.data ?? null}
      isLoading={cart.isPending}
      error={cart.error}
      onRetry={() => cart.refetch()}
      onQuantity={actions.setQuantity}
      onRemove={actions.remove}
      pendingLineId={actions.pendingLineId}
      actionError={actions.error}
    />
  );
}
