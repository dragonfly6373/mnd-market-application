// Cluster picker (Storefront SAD §4 J1; E02-T01, E02-T15). Clusters by name, or, after the buyer taps
// "Dùng vị trí của tôi" and allows it, the clusters covering their position nearest first: zmp-sdk gives a
// location token that only the backend can convert (backend ADR-054, provisional mock until E19-T12). Any
// failure keeps the list by name. Choosing a cluster stores it and opens home.
import { NearbyFailure, useClusterStore, useClusters, useNearbyClusters } from '@mnd-market/shared-logic';
import { ClusterPicker, LocationStatus } from '@mnd-market/ui';
import { useNavigate } from 'react-router';
import { useZalo } from '../app/zalo.js';

// Zalo's review asks that the purpose be explained before the permission prompt (policy 3.3.4).
const LOCATION_PURPOSE = 'Chia sẻ vị trí để xem các chợ gần bạn trước. Vị trí chỉ dùng để sắp xếp danh sách, không được lưu lại.';

function locationStatusOf(nearby) {
  if (nearby.isPending) return LocationStatus.LOCATING;
  if (nearby.isSuccess) return LocationStatus.ON;
  if (nearby.isError) return nearby.error?.reason === NearbyFailure.DENIED ? LocationStatus.DENIED : LocationStatus.UNAVAILABLE;
  return LocationStatus.IDLE;
}

export function ClusterPickerPage() {
  const navigate = useNavigate();
  const zalo = useZalo();
  const selectedId = useClusterStore((state) => state.cluster?.id ?? null);
  const removedCluster = useClusterStore((state) => state.removedCluster);
  const clusters = useClusters();
  const nearby = useNearbyClusters(zalo);
  const locationStatus = locationStatusOf(nearby);
  const located = locationStatus === LocationStatus.ON;

  function select(cluster) {
    useClusterStore.getState().selectCluster(cluster);
    navigate('/');
  }

  return (
    <section className="page" aria-labelledby="cluster-picker-title">
      <h1 id="cluster-picker-title" className="page__title">
        Chọn chợ của bạn
      </h1>
      <ClusterPicker
        clusters={located ? nearby.data : clusters.data}
        isLoading={located ? false : clusters.isPending}
        error={located ? null : clusters.error}
        onRetry={() => clusters.refetch()}
        selectedId={selectedId}
        onSelect={select}
        notice={removedCluster ? `Chợ ${removedCluster.name} không còn hoạt động. Vui lòng chọn chợ khác.` : null}
        location={{ status: locationStatus, onRequest: nearby.locate, onShowAll: nearby.reset, purpose: LOCATION_PURPOSE }}
      />
    </section>
  );
}
