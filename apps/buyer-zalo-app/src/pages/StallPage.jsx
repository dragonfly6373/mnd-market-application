// Stall detail (Storefront SAD §4 J3, E02-T03) in the Mini App: the public profile, then the stall's
// products. Zalo draws the top bar and its back button. "Liên hệ qua Zalo" opens a chat with the seller when
// the stall has a Zalo contact, with no pre-filled message (ADR-003 D6; E02-T11); no phone is ever shown
// (ADR-001 D9).
import { SessionStatus, signInPath, useAddToCart, useClusterStore, useProductReviewsPanel, useSessionStore, useSlotAvailability, useSlotPicking, useSlotWaitlist, useStallDetail, useStoreRating, useVariantResources } from '@mnd-market/shared-logic';
import { AddToCart, EmptyState, ErrorState, ListingResults, LoadingState, ProductReviews, RatingSummary, SlotPicker, StallHeader, StallPhotos, ZaloContactButton, cartErrorCopy, stallSwitchConfirmOptions, useConfirm } from '@mnd-market/ui';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useZalo } from '../app/zalo.js';

export function StallPage() {
  const { stallId } = useParams();
  const cluster = useClusterStore((state) => state.cluster);
  const { stall, products } = useStallDetail({ stallId, fallbackClusterId: cluster?.id ?? null });
  const ordering = useStallOrdering({ stall: stall.data, cluster, listings: products.listings });
  const zalo = useZalo();
  const zaloUserId = stall.data?.contact?.zaloUserId;

  if (stall.isLoading) return <LoadingState label="Đang tải gian hàng…" />;
  if (stall.notFound || stall.error) {
    return (
      <section className="page stall-page" aria-labelledby="stall-title">
        <h1 id="stall-title" className="page__title">
          {stall.notFound ? 'Không tìm thấy gian hàng' : 'Gian hàng'}
        </h1>
        {stall.notFound ? (
          <EmptyState
            icon="storefront-outline"
            title="Gian hàng này không có hoặc đã ngừng bán"
            action={
              <Link to="/" className="button button--primary">
                Về trang chủ
              </Link>
            }
          />
        ) : (
          <ErrorState error={stall.error} onRetry={stall.onRetry} />
        )}
      </section>
    );
  }
  return (
    <section className="page stall-page" aria-labelledby="stall-title">
      <StallHeader stall={stall.data} titleId="stall-title" clusterName={stall.clusterName} contact={zaloUserId ? <ZaloContactButton onOpen={() => zalo.openChat(zaloUserId)} /> : null} />
      <StallRating storeId={stall.data.storeId} />
      <StallPhotos photos={stall.data.photos} stallName={stall.data.name} />
      {ordering.notice}
      <h2 className="stall-page__section-title">Thực đơn</h2>
      <ListingResults {...products} inStall renderAction={ordering.renderAction} />
      {ordering.dialog}
    </section>
  );
}

/**
 * Add to cart from this stall (ADR-005 D1, D4, D6, D8): disabled while the stall is not operating (the header
 * says why) or when it belongs to another cluster than the one selected; the stall-switch dialog first when
 * the current cart has another stall's lines; then a status line or the refusal. A bookable variant (known from the
 * booking lookup, R35 built, ADR-019 D1, D4) shows "Chọn giờ" and opens the slot picker instead (E05-T02).
 */
function useStallOrdering({ stall, cluster, listings }) {
  const [confirm, dialog] = useConfirm();
  const { add, pendingVariantId, error, clearError } = useAddToCart({ confirmSwitch: (names) => confirm(stallSwitchConfirmOptions(names)) });
  const [added, setAdded] = useState(null);
  const signedIn = useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;
  const otherCluster = Boolean(stall?.clusterId && cluster && stall.clusterId !== cluster.id);
  const canOrder = Boolean(stall?.operatingNow && cluster && stall.storeId && !otherCluster);

  const onAdd = async (listing, variantId) => {
    setAdded(null);
    const result = await add({ stall, cluster, variantId });
    if (result.ok) setAdded(listing.title);
  };
  // Which variants on screen are bookable: one call for the menu (ADR-019 D4). A failed lookup leaves every variant ordinary.
  const lookup = useVariantResources({ variantIds: (listings ?? []).flatMap((l) => l.variants.map((v) => v.id)), channelId: cluster?.salesChannelId ?? null });
  useEffect(() => {
    if (lookup.error) console.warn('The booking lookup failed: every variant is shown as an ordinary one');
  }, [lookup.error]);
  const picker = useSlotPicking({ stall, cluster, add, clearError, onHeld: (listing) => setAdded(listing.title) });
  const picking = picker.picking;
  // ADR-023 D6: "Báo khi có chỗ" on a full slot; the waitlist is read only while the picker is open.
  const waitlist = useSlotWaitlist({ enabled: Boolean(picker.picking) });
  const useSlotsFor = (days) => useSlotAvailability({ resourceId: picking?.booking?.resourceId ?? null, cluster, days });
  const failure = error ? cartErrorCopy(error) : null;
  return {
    dialog: (
      <>
        {dialog}
        {picking && (
          <SlotPicker
            dish={picking.listing.title}
            variantTitle={picking.listing.variants.find((v) => v.id === picking.variantId)?.title ?? ''}
            durationMinutes={picking.booking?.durationMinutes ?? null}
            useSlots={useSlotsFor}
            signedIn={signedIn}
            signIn={
              <Link className="button button--primary" to={signInPath(`/stalls/${encodeURIComponent(stall?.id ?? '')}`)}>
                Đăng nhập để giữ chỗ
              </Link>
            }
            busy={picker.busy}
            problem={picker.problem}
            onConfirm={picker.confirm}
            onCancel={() => {
              waitlist.clearProblem();
              picker.close();
            }}
            onWaitlist={waitlist.join}
            waitlisted={waitlist.waiting}
            waitlistBusySlotId={waitlist.busySlotId}
            waitlistProblem={waitlist.problem}
          />
        )}
      </>
    ),
    // ADR-015 D7, D8: the review panel opens on tap under each card; a signed-out buyer is asked to sign in to vote or report.
    renderAction: (listing) => (
      <>
        <AddToCart listing={listing} bookable={lookup.resources} onPickSlot={(variantId) => picker.open(listing, variantId, lookup.resources.get(variantId))} disabled={!canOrder} pending={listing.variants.some((v) => v.id === pendingVariantId)} onAdd={(variantId) => onAdd(listing, variantId)} />
        <ProductReviews
          productId={listing.id}
          usePanel={useProductReviewsPanel}
          dish={listing.title}
          signedIn={signedIn}
          signIn={<p className="order-detail__muted"><Link to={signInPath(`/stalls/${encodeURIComponent(stall?.id ?? "")}`)}>Đăng nhập</Link> để chọn hữu ích hoặc báo cáo đánh giá.</p>}
        />
      </>
    ),
    notice: (
      <>
        {(otherCluster || !cluster) && stall?.operatingNow && (
          <p className="stall-page__note">
            Gian hàng này thuộc chợ khác với chợ bạn đang chọn. <Link to="/clusters">Đổi chợ</Link> để đặt món.
          </p>
        )}
        <p className="stall-page__added" role="status">
          {added && (
            <>
              Đã thêm {added} vào giỏ. <Link to="/cart">Xem giỏ hàng</Link>
            </>
          )}
        </p>
        {failure && <ErrorState error={error} title={failure.title} description={failure.description} />}
      </>
    ),
  };
}

/** The stall's seller rating (ADR-015 D3). A failed or pending read shows nothing and never blocks the page. */
function StallRating({ storeId }) {
  const rating = useStoreRating(storeId);
  return <RatingSummary summary={rating.data} />;
}
