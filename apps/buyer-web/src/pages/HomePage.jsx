// Home (Storefront SAD §4 J1–J2). Without a selected cluster it opens the picker; listings come in E02-T02.
import { useClusterStore } from '@mnd-market/shared-logic';
import { EmptyState } from '@mnd-market/ui';
import { Navigate } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';

export function HomePage() {
  usePageTitle('Trang chủ');
  const cluster = useClusterStore((state) => state.cluster);
  if (!cluster) return <Navigate to="/chon-cho" replace />;
  return (
    <section className="page" aria-labelledby="home-title">
      <p className="page__eyebrow">Chợ của bạn</p>
      <h1 id="home-title" className="page__title">
        {cluster.name}
      </h1>
      <EmptyState
        icon="storefront-outline"
        title="Chưa có gian hàng để hiển thị"
        description="Món ăn và gian hàng trong khu chợ của bạn sẽ hiện ở đây."
      />
    </section>
  );
}
