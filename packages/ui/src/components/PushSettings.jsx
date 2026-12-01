// Order notifications settings (Storefront SAD §4 J7; ADR-003 D7). Presentational: the app reads the browser and
// passes what it found and the actions in. `support` is 'supported' | 'unsupported'; `permission` is the browser's
// ('default' | 'granted' | 'denied'); `problem` is null | 'failed' | 'channelOff' | 'preferenceFailed'.
import { Icon, Spinner } from './Icon.jsx';

const PROBLEMS = {
  failed: 'Không thể thay đổi thông báo. Vui lòng thử lại.',
  channelOff: 'Thông báo chưa khả dụng lúc này. Vui lòng thử lại sau.',
  preferenceFailed: 'Không lưu được lựa chọn. Vui lòng thử lại.',
};

/**
 * @param {{ support: string, permission: string, subscribed: boolean, optedOut: boolean, busy: boolean,
 *   problem: string|null, onTurnOn: () => void, onTurnOff: () => void, onOptedOutChange: (optedOut: boolean) => void }} props
 */
export function PushSettings({ support, permission, subscribed, optedOut, busy, problem, onTurnOn, onTurnOff, onOptedOutChange }) {
  const note = (() => {
    if (support !== 'supported') return 'Trình duyệt này chưa hỗ trợ thông báo đơn hàng. Bạn vẫn xem được trạng thái trong "Đơn hàng của tôi".';
    if (permission === 'denied') return 'Thông báo đang bị chặn cho trang này. Hãy cho phép thông báo trong cài đặt trình duyệt, rồi quay lại đây.';
    return null;
  })();
  const active = subscribed && permission === 'granted';
  return (
    <div className="push-settings">
      <p className="push-settings__status">
        <Icon name={active ? 'bell-outline' : 'bell-off-outline'} />
        <span>{active ? 'Thông báo đơn hàng đang bật trên thiết bị này.' : 'Thông báo đơn hàng đang tắt trên thiết bị này.'}</span>
      </p>
      {note && <p className="push-settings__note">{note}</p>}
      {support === 'supported' && permission !== 'denied' && (
        <button type="button" className={`button ${active ? 'button--secondary' : 'button--primary'}`} onClick={active ? onTurnOff : onTurnOn} disabled={busy}>
          {busy ? <Spinner /> : <Icon name={active ? 'bell-off-outline' : 'bell-outline'} />}
          {active ? 'Tắt thông báo' : 'Bật thông báo'}
        </button>
      )}
      <label className="push-settings__choice">
        <input type="checkbox" checked={!optedOut} disabled={busy} onChange={(event) => onOptedOutChange(!event.target.checked)} />
        <span>Nhận thông báo đơn hàng trên mọi thiết bị của tôi</span>
      </label>
      <p className="push-settings__note">Thông báo chỉ cho biết trạng thái đơn hàng. Chạm vào thông báo để xem chi tiết.</p>
      {problem && (
        <p className="push-settings__error" role="alert">
          {PROBLEMS[problem] ?? PROBLEMS.failed}
        </p>
      )}
    </div>
  );
}
