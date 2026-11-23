// The whole screen when the app's deployment configuration cannot be used (ADR-003 D2): each app renders
// it instead of its router, before any request. It names the problem code only, never a configured value,
// since a wrong value may be a secret pasted into the wrong variable.
import { ConfigProblem } from '@mnd-market/shared-logic';
import { Icon } from './Icon.jsx';

const KNOWN_PROBLEMS = new Set(Object.values(ConfigProblem));

/** @param {{ problem?: string }} props a ConfigProblem value from resolveStorefrontConfig() */
export function ConfigurationError({ problem }) {
  return (
    <main className="config-error">
      <div className="state state--error" role="alert">
        <Icon name="alert-circle-outline" className="state__icon" />
        <h1 className="state__title">Ứng dụng chưa được cấu hình đúng</h1>
        <p className="state__description">MND Market chưa thể kết nối tới chợ. Vui lòng thử lại sau, hoặc báo cho ban quản lý chợ.</p>
        {KNOWN_PROBLEMS.has(problem) && <p className="state__meta">Mã lỗi: {problem}</p>}
      </div>
    </main>
  );
}
