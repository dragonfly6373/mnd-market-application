// Home (Storefront SAD §4 J1–J2). Without a selected cluster it opens the picker. Zalo draws the top bar,
// so the cluster and its "Đổi chợ" link sit at the top of the page. Then the time-slot heading, search,
// category and fulfillment filters (kept in the URL), and the cluster's listings (E02-T02).
import { searchPath, stallPath, useClusterStore, useHomeDiscovery } from '@mnd-market/shared-logic';
import { CategoryChips, FulfillmentFilter, HeaderSearch, Icon, ListingResults, SearchBox, TimeSlotHeading } from '@mnd-market/ui';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';

/** The stall name on each card opens the stall page (E02-T03). */
const stallLink = (listing) => <Link to={stallPath(listing.stallId)}>{listing.stallName}</Link>;

export function HomePage() {
  const cluster = useClusterStore((state) => state.cluster);
  if (!cluster) return <Navigate to="/clusters" replace />;
  return <Discovery cluster={cluster} />;
}

function Discovery({ cluster }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const discovery = useHomeDiscovery({ cluster, searchParams, setSearchParams });
  const navigate = useNavigate();
  return (
    <section className="page home" aria-labelledby="home-title">
      <div className="page__header">
        <div>
          <p className="page__eyebrow">Chợ của bạn</p>
          <h1 id="home-title" className="page__title">
            {cluster.name}
          </h1>
        </div>
        <Link to="/clusters" className="button button--secondary">
          <Icon name="map-marker-outline" />
          Đổi chợ
        </Link>
      </div>
      <HeaderSearch onSearch={(q) => navigate(searchPath(q))} />
      <TimeSlotHeading slot={discovery.slot} />
      <SearchBox {...discovery.search} />
      <CategoryChips categories={discovery.categories.items} isLoading={discovery.categories.isLoading} selectedId={discovery.categories.selectedId} onSelect={discovery.categories.onSelect} />
      <FulfillmentFilter {...discovery.fulfillment} />
      <ListingResults {...discovery.results} renderStallName={stallLink} />
    </section>
  );
}
