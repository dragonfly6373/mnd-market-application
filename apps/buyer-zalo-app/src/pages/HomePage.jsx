// Home (Storefront SAD §4 J1–J2). Without a selected cluster it opens the picker. Zalo draws the top bar,
// so the cluster and its "Đổi chợ" link sit at the top of the page. Listings come in E02-T02.
import { useClusterStore } from '@mnd-market/shared-logic';
import { EmptyState, Icon } from '@mnd-market/ui';
import { Link, Navigate } from 'react-router';

export function HomePage() {
  const cluster = useClusterStore((state) => state.cluster);
  if (!cluster) return <Navigate to="/chon-cho" replace />;
  return (
    <section className="page" aria-labelledby="home-title">
      <div className="page__header">
        <div>
          <p className="page__eyebrow">Chợ của bạn</p>
          <h1 id="home-title" className="page__title">
            {cluster.name}
          </h1>
        </div>
        <Link to="/chon-cho" className="button button--secondary">
          <Icon name="map-marker-outline" />
          Đổi chợ
        </Link>
      </div>
      <EmptyState
        icon="storefront-outline"
        title="Chưa có gian hàng để hiển thị"
        description="Món ăn và gian hàng trong khu chợ của bạn sẽ hiện ở đây."
      />
    </section>
  );
}
