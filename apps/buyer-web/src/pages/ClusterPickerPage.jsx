// Cluster picker (Storefront SAD §4 J1, E02-T01): every cluster by name, or, after the buyer allows
// location, the clusters covering it nearest first. Choosing one stores it and opens home.
import { useClusterStore, useClusters } from '@mnd-market/shared-logic';
import { ClusterPicker, LocationStatus } from '@mnd-market/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { LocationError, requestBrowserLocation } from '../platform/location.js';

export function ClusterPickerPage() {
  usePageTitle('Chọn chợ');
  const navigate = useNavigate();
  const selectedId = useClusterStore((state) => state.cluster?.id ?? null);
  const removedCluster = useClusterStore((state) => state.removedCluster);
  const [coords, setCoords] = useState(null);
  const [locationStatus, setLocationStatus] = useState(LocationStatus.IDLE);
  const clusters = useClusters({ coords });

  function useMyLocation() {
    setLocationStatus(LocationStatus.LOCATING);
    requestBrowserLocation().then(
      (position) => {
        setCoords(position);
        setLocationStatus(LocationStatus.ON);
      },
      ({ reason }) => {
        setCoords(null);
        setLocationStatus(reason === LocationError.DENIED ? LocationStatus.DENIED : LocationStatus.UNAVAILABLE);
      },
    );
  }

  function showAll() {
    setCoords(null);
    setLocationStatus(LocationStatus.IDLE);
  }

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
        location={{ status: locationStatus, onRequest: useMyLocation, onShowAll: showAll }}
      />
    </section>
  );
}
