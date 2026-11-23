import { EmptyState } from '@mnd-market/ui';
import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="page" aria-labelledby="not-found-title">
      <h1 id="not-found-title" className="page__title">
        Không tìm thấy trang
      </h1>
      <EmptyState
        icon="map-marker-outline"
        title="Trang này không có hoặc đã được chuyển đi"
        action={
          <Link to="/" className="button button--primary">
            Về trang chủ
          </Link>
        }
      />
    </section>
  );
}
