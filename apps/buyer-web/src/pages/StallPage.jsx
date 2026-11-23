// Stall detail (Storefront SAD §4 J3, E02-T03): the public profile, then the stall's products. Ordering
// starts in E02-T04 and Contact via Zalo in E02-T11; no phone is ever shown (ADR-001 D9).
import { useClusterStore, useStallDetail } from '@mnd-market/shared-logic';
import { EmptyState, ErrorState, ListingResults, LoadingState, StallHeader } from '@mnd-market/ui';
import { Link, useParams } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';

export function StallPage() {
  const { stallId } = useParams();
  const selectedClusterId = useClusterStore((state) => state.cluster?.id ?? null);
  const { stall, products } = useStallDetail({ stallId, fallbackClusterId: selectedClusterId });
  usePageTitle(stall.data?.name ?? (stall.notFound ? 'Không tìm thấy gian hàng' : 'Gian hàng'));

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
      <StallHeader stall={stall.data} titleId="stall-title" />
      <h2 className="stall-page__section-title">Thực đơn</h2>
      <ListingResults {...products} inStall />
    </section>
  );
}
