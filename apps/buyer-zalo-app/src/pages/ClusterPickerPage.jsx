// Cluster picker (Storefront SAD §4 J1, E02-T01). Clusters by name only: zmp-sdk's getLocation() gives a
// token that only the backend can convert, so nearest-first waits for request R7 (user decision
// 2026-11-23). Choosing a cluster stores it and opens home.
import { useClusterStore, useClusters } from '@mnd-market/shared-logic';
import { ClusterPicker } from '@mnd-market/ui';
import { useNavigate } from 'react-router';

export function ClusterPickerPage() {
  const navigate = useNavigate();
  const selectedId = useClusterStore((state) => state.cluster?.id ?? null);
  const removedCluster = useClusterStore((state) => state.removedCluster);
  const clusters = useClusters();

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
        clusters={clusters.data}
        isLoading={clusters.isPending}
        error={clusters.error}
        onRetry={() => clusters.refetch()}
        selectedId={selectedId}
        onSelect={select}
        notice={removedCluster ? `Chợ ${removedCluster.name} không còn hoạt động. Vui lòng chọn chợ khác.` : null}
      />
    </section>
  );
}
