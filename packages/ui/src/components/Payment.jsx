// The payment screen's parts (ADR-007; Storefront SAD §4 J6, §7). Presentational: the app reads the order
// and the instructions and passes them in. The QR code is drawn from the backend's payload, unchanged (D2).
// The payee's bank account is shown here only; never logged (D7).
import { formatVnd } from '@mnd-market/shared-logic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { encode } from 'uqr';
import { Icon } from './Icon.jsx';
import { EmptyState } from './states.jsx';

/** EMVCo QR codes are usually level M; a 4-module quiet zone, as the QR standard asks. */
const QR_OPTIONS = Object.freeze({ ecc: 'M', border: 4 });

/** The module grid (`true` = dark), quiet zone included, for exactly this payload. */
export function qrModules(payload) {
  return encode(payload, QR_OPTIONS).data;
}

function modulesPath(modules) {
  let d = '';
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) d += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return d;
}

/**
 * The QR code as one SVG path, dark on light in every theme. `label` names it for screen readers.
 * @param {{ payload: string, label: string }} props
 */
export function QrCode({ payload, label }) {
  const modules = useMemo(() => qrModules(payload), [payload]);
  const size = modules.length;
  return (
    <svg className="qr-code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" focusable="false">
      <rect className="qr-code__light" width={size} height={size} />
      <path className="qr-code__dark" d={modulesPath(modules)} />
    </svg>
  );
}

/**
 * The same code as a PNG, for "Lưu ảnh mã QR" (D4). Image pixels, not styles, so the colours are literal.
 * @returns {Promise<Blob>}
 */
export function qrPngBlob(payload, { scale = 8 } = {}) {
  const modules = qrModules(payload);
  const canvas = document.createElement('canvas');
  canvas.width = modules.length * scale;
  canvas.height = modules.length * scale;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000000';
  modules.forEach((row, y) => row.forEach((dark, x) => dark && context.fillRect(x * scale, y * scale, scale, scale)));
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The QR image could not be created'))), 'image/png'));
}

const browserWriteText = () => (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function' ? (value) => navigator.clipboard.writeText(value) : null);

/**
 * A value with "Sao chép" (D4): the clipboard when it works, announced politely; otherwise the value,
 * selected in a read-only field, to copy by hand. `writeText` lets the Mini App pass its own clipboard.
 * `display` is what the buyer reads when it differs from what is copied (an amount: "45.000 ₫" copies "45000").
 * @param {{ label: string, value: string, display?: string, writeText?: (value: string) => Promise<void> }} props
 */
export function CopyValue({ label, value, display, writeText }) {
  const [status, setStatus] = useState('idle');
  const field = useRef(null);

  useEffect(() => {
    if (status !== 'manual') return;
    field.current?.focus();
    field.current?.select();
  }, [status]);

  const copy = async () => {
    const write = writeText ?? browserWriteText();
    try {
      if (!write) throw new Error('No clipboard');
      await write(value);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  };

  return (
    <div className="copy-value">
      <p className="copy-value__label">{label}</p>
      <div className="copy-value__row">
        <span className="copy-value__value">{display ?? value}</span>
        <button type="button" className="button button--secondary copy-value__button" onClick={copy} aria-label={`Sao chép ${label.toLowerCase()}`}>
          <Icon name="content-copy" />
          Sao chép
        </button>
      </div>
      {status === 'manual' && <input ref={field} className="field__input copy-value__manual" readOnly value={value} aria-label={label} onFocus={(e) => e.target.select()} />}
      <p className="copy-value__status" role="status">
        {status === 'copied' && 'Đã sao chép'}
        {status === 'manual' && 'Không sao chép tự động được. Hãy sao chép thủ công.'}
      </p>
    </div>
  );
}

/**
 * VietQR instructions as received (D3): the code, the amount, the reference and the payee, with the copy and
 * save actions and the stall-confirms message. No "I have paid" button.
 * @param {{ instructions: ReturnType<import('@mnd-market/shared-logic').toPaymentInstructions>,
 *   onSaveQr?: () => void, saveFailed?: boolean, writeText?: (value: string) => Promise<void> }} props
 */
export function VietQrPayment({ instructions, onSaveQr, saveFailed = false, writeText }) {
  const { qrPayload, amount, reference, payee } = instructions;
  const bank = payee.bankName ?? (payee.bankBin ? `Mã ngân hàng ${payee.bankBin}` : null);
  return (
    <div className="payment payment--vietqr">
      <p className="payment__lead">
        <Icon name="qrcode-scan" />
        Quét mã bằng ứng dụng ngân hàng, hoặc chuyển khoản theo thông tin bên dưới.
      </p>
      <div className="payment__qr">
        <QrCode payload={qrPayload} label={`Mã VietQR chuyển khoản ${formatVnd(amount)}`} />
        {onSaveQr && (
          <button type="button" className="button button--secondary" onClick={onSaveQr}>
            <Icon name="download" />
            Lưu ảnh mã QR
          </button>
        )}
        {saveFailed && (
          <p className="payment__hint" role="alert">
            Không lưu được ảnh. Bạn có thể chụp màn hình mã QR.
          </p>
        )}
      </div>
      {/* ADR-009 D2: the amount is copied as the exact whole number the payload holds. */}
      <CopyValue label="Số tiền" value={String(amount)} display={formatVnd(amount)} writeText={writeText} />
      <dl className="payment__facts">
        {bank && (
          <div className="payment__fact">
            <dt>Ngân hàng</dt>
            <dd>{bank}</dd>
          </div>
        )}
        {payee.accountName && (
          <div className="payment__fact">
            <dt>Chủ tài khoản</dt>
            <dd>{payee.accountName}</dd>
          </div>
        )}
      </dl>
      {payee.accountNumber && <CopyValue label="Số tài khoản" value={payee.accountNumber} writeText={writeText} />}
      <CopyValue label="Nội dung chuyển khoản" value={reference} writeText={writeText} />
      <p className="payment__note">
        <Icon name="information-outline" />
        Gian hàng sẽ xác nhận khi nhận được tiền. Bạn không cần bấm gì thêm.
      </p>
    </div>
  );
}

/**
 * Cash on delivery or at pickup (D5).
 * @param {{ total: number|null, fulfillmentMode: 'DELIVERY'|'PICKUP'|null }} props
 */
export function CashPayment({ total, fulfillmentMode }) {
  return (
    <div className="payment payment--cash">
      <p className="payment__lead">
        <Icon name="cash" />
        {total !== null ? (
          <span>
            Thanh toán <strong>{formatVnd(total)}</strong> bằng tiền mặt khi nhận món.
          </span>
        ) : (
          'Thanh toán bằng tiền mặt khi nhận món.'
        )}
      </p>
      {fulfillmentMode === 'DELIVERY' && <p>Gian hàng sẽ giao món tận nơi cho bạn.</p>}
      {fulfillmentMode === 'PICKUP' && <p>Bạn đến gian hàng lấy món và thanh toán tại đó.</p>}
      <p className="payment__note">
        <Icon name="information-outline" />
        Gian hàng sẽ xác nhận khi nhận được tiền.
      </p>
    </div>
  );
}

const SETTLED = {
  captured: { icon: 'check-circle-outline', title: 'Gian hàng đã xác nhận nhận tiền', description: 'Đơn hàng của bạn đang được chuẩn bị.' },
  wallet: { icon: 'check-circle-outline', title: 'Đã thanh toán bằng số dư ví', description: 'Đơn hàng của bạn đang được chuẩn bị.' },
  canceled: { icon: 'close-circle-outline', title: 'Đơn hàng đã huỷ', description: 'Liên hệ gian hàng nếu bạn cần hỏi thêm.' },
  processing: { icon: 'information-outline', title: 'Đang xử lý', description: 'Thông tin thanh toán đang được cập nhật.' },
  unavailable: { icon: 'alert-circle-outline', title: 'Chưa có thông tin chuyển khoản', description: 'Vui lòng kiểm tra lại sau ít phút.' },
};

/**
 * A payment that shows no instructions: confirmed, cancelled, still processing, or instructions missing.
 * @param {{ view: 'captured'|'wallet'|'canceled'|'processing'|'unavailable', action?: import('react').ReactNode }} props
 */
export function PaymentStatus({ view, action }) {
  const copy = SETTLED[view] ?? SETTLED.processing;
  return <EmptyState icon={copy.icon} title={copy.title} description={copy.description} action={action} />;
}
