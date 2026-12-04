// Search results (Storefront SAD §4 J12; ADR-030). `/search?q=&page=`: the URL is the state. Needs a selected cluster (its sales
// channel scopes the search); without one the cluster picker opens.
import { stallPath, useClusterStore, useStoreSearch } from '@mnd-market/shared-logic';
import { SearchFilters, SearchPageBox, SearchResults } from '@mnd-market/ui';
import { Link, Navigate, useSearchParams } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';

const stallLink = (hit) => (
  <Link to={stallPath(hit.stall.id)} className="button button--secondary">
    Xem gian hàng
  </Link>
);
const homeLink = (
  <Link to="/" className="button button--secondary">
    Về trang chủ
  </Link>
);

export function SearchPage() {
  usePageTitle('Tìm kiếm');
  const cluster = useClusterStore((state) => state.cluster);
  if (!cluster) return <Navigate to="/clusters" replace />;
  return <Search cluster={cluster} />;
}

function Search({ cluster }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = useStoreSearch({ cluster, searchParams, setSearchParams });
  return (
    <section className="page search-page" aria-labelledby="search-title">
      <div>
        <p className="page__eyebrow">{cluster.name}</p>
        <h1 id="search-title" className="page__title">
          Tìm kiếm
        </h1>
      </div>
      <SearchPageBox box={search.box} />
      <SearchFilters filters={search.filters} />
      <SearchResults results={search.results} renderStallLink={stallLink} homeLink={homeLink} />
    </section>
  );
}
