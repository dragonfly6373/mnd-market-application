// Stall detail header (Storefront SAD §4 J3, §8; E02-T03). Presentational: the app's stall page owns the
// queries and passes the profile from shared-logic toStallProfile() in. It never receives a phone or a
// Zalo user ID (ADR-001 D9, ADR-003 D6); Contact via Zalo is added in E02-T11.
import { Fulfillment } from '@mnd-market/shared-logic';
import { Icon } from './Icon.jsx';

const MODES = {
  [Fulfillment.SELF_DELIVERY]: { label: 'Giao tận nơi', icon: 'truck-delivery-outline' },
  [Fulfillment.PICKUP]: { label: 'Tự đến lấy', icon: 'walk' },
};
// ADR-008 D1: phase 1 self-delivery stays inside the stall's cluster, so the mode names it once it is known.
const modeView = (mode, clusterName) =>
  mode === Fulfillment.SELF_DELIVERY && clusterName ? { label: `Giao trong ${clusterName}`, icon: 'map-marker-radius' } : MODES[mode];

const hoursText = ({ opening, closing }) => `${opening} – ${closing}`;

/**
 * Name (the page's h1, with `titleId` for the page's `aria-labelledby`), public location label, today's
 * hours, whether it is selling now, and its fulfillment modes. A stall that is not selling says why, and
 * when to come back; ordering is disabled from `stall.operatingNow` (E02-T04). `clusterName` is the stall's
 * own cluster, or null while unknown (E02-T16).
 */
export function StallHeader({ stall, titleId, clusterName = null }) {
  const { todayHours: hours } = stall;
  return (
    <header className="stall-header">
      <p className="page__eyebrow">Gian hàng</p>
      <h1 id={titleId} className="page__title">
        {stall.name}
      </h1>
      {stall.locationLabel && (
        <p className="stall-header__line">
          <Icon name="map-marker-outline" />
          <span>{stall.locationLabel}</span>
        </p>
      )}
      <p className="stall-header__line">
        <Icon name="clock-outline" />
        <span>{hours ? `Hôm nay mở cửa ${hoursText(hours)}` : 'Hôm nay không mở cửa'}</span>
        <span className={stall.operatingNow ? 'badge badge--open' : 'badge'}>{stall.operatingNow ? 'Đang bán' : 'Chưa mở bán'}</span>
      </p>
      {stall.fulfillmentModes.length > 0 && (
        <ul className="stall-header__modes" aria-label="Cách nhận món">
          {stall.fulfillmentModes.map((mode) => {
            const view = modeView(mode, clusterName);
            return (
              <li key={mode} className="stall-header__mode">
                <Icon name={view.icon} />
                {view.label}
              </li>
            );
          })}
        </ul>
      )}
      {!stall.operatingNow && (
        <p className="stall-header__notice">
          <Icon name="information-outline" />
          <span>
            {hours
              ? `Gian hàng chưa mở bán lúc này. Bạn có thể đặt món trong giờ mở cửa ${hoursText(hours)}.`
              : 'Hôm nay gian hàng không mở bán. Vui lòng quay lại sau.'}
          </span>
        </p>
      )}
    </header>
  );
}
