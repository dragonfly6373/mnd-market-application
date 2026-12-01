// Cluster picker body (Storefront SAD §4 J1, E02-T01). Presentational: the app renders the page heading
// and passes the cluster query result, the selection, and the location controls: browser geolocation on the
// web (E02-T01), a Zalo location token in the Mini App (E02-T15), which also passes a `purpose` line, shown
// before the buyer asks, as Zalo's review requires.
import { formatDistance } from '@mnd-market/shared-logic';
import { Icon } from './Icon.jsx';
import { EmptyState, ErrorState, LoadingState } from './states.jsx';

export const LocationStatus = Object.freeze({
  IDLE: 'idle',
  LOCATING: 'locating',
  ON: 'on',
  DENIED: 'denied',
  UNAVAILABLE: 'unavailable',
});

const LOCATION_MESSAGE = {
  [LocationStatus.LOCATING]: 'Đang lấy vị trí của bạn…',
  [LocationStatus.ON]: 'Các chợ phục vụ vị trí của bạn, gần nhất trước.',
  [LocationStatus.DENIED]: 'Bạn chưa cho phép dùng vị trí. Danh sách được xếp theo tên.',
  [LocationStatus.UNAVAILABLE]: 'Chưa lấy được vị trí lúc này. Danh sách được xếp theo tên.',
};

/** The clusters as buttons; the selected one is marked `aria-current` and labelled "Đang chọn". */
export function ClusterList({ clusters, selectedId, onSelect }) {
  return (
    <ul className="cluster-list" aria-label="Danh sách chợ">
      {clusters.map((cluster) => {
        const selected = cluster.id === selectedId;
        const distance = formatDistance(cluster.distanceM);
        return (
          <li key={cluster.id}>
            <button type="button" className="cluster-option" aria-current={selected ? 'true' : undefined} onClick={() => onSelect(cluster)}>
              <Icon name="map-marker-outline" className="cluster-option__icon" />
              <span className="cluster-option__text">
                <span className="cluster-option__name">{cluster.name}</span>
                {cluster.area && <span className="cluster-option__meta">{cluster.area}</span>}
              </span>
              {distance && <span className="cluster-option__distance">{distance}</span>}
              {selected && (
                <span className="cluster-option__current">
                  <Icon name="check" />
                  Đang chọn
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function LocationPanel({ status, onRequest, onShowAll, purpose = null }) {
  const canRequest = status === LocationStatus.IDLE || status === LocationStatus.UNAVAILABLE || status === LocationStatus.LOCATING;
  return (
    <div className="location-panel">
      {purpose && canRequest && <p className="location-panel__purpose">{purpose}</p>}
      {/* Always rendered, so a change of status is announced. */}
      <p className="location-panel__message" role="status">
        {LOCATION_MESSAGE[status] ?? ''}
      </p>
      {canRequest && (
        <button type="button" className="button button--secondary" onClick={onRequest} disabled={status === LocationStatus.LOCATING}>
          <Icon name={status === LocationStatus.LOCATING ? 'loading' : 'crosshairs-gps'} className={status === LocationStatus.LOCATING ? 'mdi-spin' : undefined} />
          {status === LocationStatus.UNAVAILABLE ? 'Thử lấy vị trí lại' : 'Dùng vị trí của tôi'}
        </button>
      )}
      {status === LocationStatus.ON && (
        <button type="button" className="button button--secondary" onClick={onShowAll}>
          Xem tất cả chợ
        </button>
      )}
    </div>
  );
}

/**
 * @param {object} props
 * @param {Array<{id: string, name: string, area: string, distanceM: number|null}>} [props.clusters]
 * @param {boolean} props.isLoading
 * @param {unknown} [props.error] an ApiRequestError
 * @param {() => void} [props.onRetry]
 * @param {string|null} [props.selectedId]
 * @param {(cluster: object) => void} props.onSelect
 * @param {string|null} [props.notice] shown once above the list, e.g. a cluster that was removed
 * @param {{ status: string, onRequest: () => void, onShowAll: () => void, purpose?: string }} [props.location]
 */
export function ClusterPicker({ clusters, isLoading, error, onRetry, selectedId = null, onSelect, notice = null, location }) {
  const located = location?.status === LocationStatus.ON;
  let content;
  if (isLoading) {
    content = <LoadingState label="Đang tải danh sách chợ…" />;
  } else if (error) {
    content = <ErrorState error={error} onRetry={onRetry} />;
  } else if (!clusters?.length && located) {
    content = (
      <EmptyState
        icon="map-marker-radius"
        title="Chưa có chợ nào phục vụ vị trí của bạn"
        description="Bạn vẫn có thể chọn trong tất cả các chợ."
        action={
          <button type="button" className="button button--primary" onClick={location.onShowAll}>
            Xem tất cả chợ
          </button>
        }
      />
    );
  } else if (!clusters?.length) {
    content = <EmptyState icon="storefront-outline" title="Chưa có chợ nào" description="Các chợ sẽ hiện ở đây khi được mở. Vui lòng quay lại sau." />;
  } else {
    content = <ClusterList clusters={clusters} selectedId={selectedId} onSelect={onSelect} />;
  }

  return (
    <div className="cluster-picker">
      <p className="cluster-picker__lead">Chọn khu dân cư của bạn để xem món ăn và gian hàng trong chợ.</p>
      {notice && (
        <p className="notice" role="status">
          <Icon name="information-outline" />
          <span>{notice}</span>
        </p>
      )}
      {location && <LocationPanel {...location} />}
      {content}
    </div>
  );
}
