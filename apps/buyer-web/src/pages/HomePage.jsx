// Home (Storefront SAD §4 J1). Empty until E02 adds cluster selection and listings.
import { usePageTitle } from '../app/use-page-title.js';
import { EmptyState } from '../components/states.jsx';

export function HomePage() {
  usePageTitle('Trang chủ');
  return (
    <section className="page" aria-labelledby="home-title">
      <h1 id="home-title" className="page__title">
        Chợ gần bạn
      </h1>
      <EmptyState
        icon="storefront-outline"
        title="Chưa có gian hàng để hiển thị"
        description="Món ăn và gian hàng trong khu chợ của bạn sẽ hiện ở đây."
      />
    </section>
  );
}
