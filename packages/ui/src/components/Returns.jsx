// Returns of one order (Storefront SAD §4 J7; ADR-029; user decision 26d). Presentational: the apps call shared-logic
// `useOrderReturns` and pass its result in, with the order's returnable lines. A request action (choose lines and
// quantities, an optional reason and note per line, ADR-034 D1), the list of the order's returns with status and refunded amount, and cancel while
// nothing was inspected. The 7-day window is told, never computed: the order read has no delivery date (ADR-029 D2).
// Notes typed here are sent and never shown again, stored or logged.
import { RETURN_NOTE_MAX, formatDaysHoursLeft, RETURN_REASONS, RETURN_WINDOW_DAYS, ReturnStatus, formatMarketDateTime, formatVnd, returnReasonLabel, returnStatusLabel } from '@mnd-market/shared-logic';
import { useId, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { Icon, Spinner } from './Icon.jsx';
import { ErrorState, LoadingState } from './states.jsx';

// ADR-029 D6, with the final backend `reason` codes (store-api cd0bc301). `refused` and `notCancelable` are the fallbacks for an unknown reason.
const PROBLEMS = {
  notDelivered: 'Đơn hàng chưa được giao nên chưa thể yêu cầu trả hàng.',
  windowClosed: `Đã quá ${RETURN_WINDOW_DAYS} ngày kể từ ngày nhận hàng nên không thể yêu cầu trả hàng cho đơn này nữa.`,
  quantityExceeded: 'Số lượng trả nhiều hơn số lượng bạn đã nhận và chưa trả. Vui lòng kiểm tra lại.',
  alreadyInspected: 'Không hủy được yêu cầu này vì gian hàng đã bắt đầu kiểm hàng trả.',
  canceled: 'Yêu cầu trả hàng này đã được hủy trước đó.',
  notActionable: 'Yêu cầu trả hàng này hiện chưa thể hủy. Vui lòng thử lại sau.',
  notCancelable: 'Không hủy được yêu cầu này vì gian hàng đã bắt đầu kiểm hàng hoặc yêu cầu đã đóng.',
  refused: `Chưa gửi được yêu cầu. Đơn hàng cần đã được giao, còn trong ${RETURN_WINDOW_DAYS} ngày kể từ ngày nhận hàng và số lượng trả không vượt quá số đã nhận.`,
  invalid: 'Vui lòng chọn ít nhất một sản phẩm với số lượng là số nguyên và kiểm tra lại ghi chú.',
  notFound: 'Không tìm thấy đơn hàng hoặc yêu cầu này trong tài khoản của bạn.',
  signIn: 'Vui lòng đăng nhập lại để trả hàng.',
  failed: 'Chưa thực hiện được. Vui lòng thử lại.',
};

const lineName = (line) => (line.variantTitle ? `${line.title} (${line.variantTitle})` : line.title);

function RequestForm({ lines, flow, onDone }) {
  const ids = useId();
  const [counts, setCounts] = useState({});
  const [details, setDetails] = useState({});
  const setDetail = (lineItemId, key, value) => setDetails((d) => ({ ...d, [lineItemId]: { ...d[lineItemId], [key]: value } }));
  const [error, setError] = useState(null);
  const submit = async (event) => {
    event.preventDefault();
    const chosen = lines.map((line) => ({ lineItemId: line.lineItemId, quantity: Number(counts[line.lineItemId] || 0), remaining: line.remaining, reasonId: details[line.lineItemId]?.reasonId ?? '', note: details[line.lineItemId]?.note ?? '' }));
    if (chosen.some((l) => !Number.isInteger(l.quantity) || l.quantity < 0 || l.quantity > l.remaining)) {
      setError('Số lượng trả phải là số nguyên, không vượt quá số lượng còn có thể trả.');
      return;
    }
    if (chosen.every((l) => l.quantity === 0)) {
      setError('Vui lòng chọn ít nhất một sản phẩm cần trả.');
      return;
    }
    setError(null);
    try {
      await flow.request({ lines: chosen.map(({ lineItemId, quantity, reasonId, note }) => ({ lineItemId, quantity, reasonId, note })) });
      onDone();
    } catch {
      // The problem is shown from `flow.requestProblem`; the form stays.
    }
  };
  return (
    <form className="order-returns__form" onSubmit={submit} noValidate>
      <fieldset className="order-returns__lines" disabled={flow.requesting}>
        <legend className="order-detail__heading">Chọn sản phẩm cần trả</legend>
        {lines.map((line) => (
          <div key={line.lineItemId} className="order-returns__line">
            <label htmlFor={`${ids}-${line.lineItemId}`}>Số lượng trả: {lineName(line)}</label>
            <span className="order-detail__muted">Tối đa {line.remaining}</span>
            <input id={`${ids}-${line.lineItemId}`} type="number" inputMode="numeric" min="0" max={line.remaining} step="1" className="review-form__input" value={counts[line.lineItemId] ?? ''} placeholder="0" onChange={(event) => { setCounts((c) => ({ ...c, [line.lineItemId]: event.target.value })); setError(null); }} />
            {Number(counts[line.lineItemId] || 0) > 0 && (
              <>
                <div className="review-form__field">
                  <label htmlFor={`${ids}-${line.lineItemId}-reason`}>
                    Lý do trả: {lineName(line)} <span className="rating-input__optional">(không bắt buộc)</span>
                  </label>
                  <select id={`${ids}-${line.lineItemId}-reason`} className="review-form__input" value={details[line.lineItemId]?.reasonId ?? ''} onChange={(event) => setDetail(line.lineItemId, 'reasonId', event.target.value)}>
                    <option value="">Chọn lý do</option>
                    {RETURN_REASONS.map((reason) => (
                      <option key={reason.id} value={reason.id}>
                        {reason.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="review-form__field">
                  <label htmlFor={`${ids}-${line.lineItemId}-note`}>
                    Ghi chú: {lineName(line)} <span className="rating-input__optional">(không bắt buộc)</span>
                  </label>
                  <textarea id={`${ids}-${line.lineItemId}-note`} className="review-form__input" rows={2} maxLength={RETURN_NOTE_MAX} value={details[line.lineItemId]?.note ?? ''} onChange={(event) => setDetail(line.lineItemId, 'note', event.target.value)} />
                </div>
              </>
            )}
          </div>
        ))}
      </fieldset>
      {(error || flow.requestProblem) && (
        <p className="rating-input__error" role="alert">
          {error ?? PROBLEMS[flow.requestProblem] ?? PROBLEMS.failed}
        </p>
      )}
      <div className="order-returns__actions">
        <button type="button" className="button button--secondary" onClick={onDone} disabled={flow.requesting}>
          Đóng
        </button>
        <button type="submit" className="button button--primary" disabled={flow.requesting}>
          {flow.requesting ? <Spinner /> : null}
          Gửi yêu cầu trả hàng
        </button>
      </div>
    </form>
  );
}

function ReturnItem({ item, titles, onCancel, busy }) {
  const requested = formatMarketDateTime(item.requestedAt);
  const inspected = item.status === ReturnStatus.PARTIALLY_RECEIVED || item.status === ReturnStatus.RECEIVED;
  return (
    <li className="order-returns__item" data-return-id={item.id}>
      <p className="order-returns__head">
        <strong>{item.displayId ? `Yêu cầu #${item.displayId}` : 'Yêu cầu trả hàng'}</strong>
        <span className={`order-returns__status order-returns__status--${item.status}`}>{returnStatusLabel(item.status)}</span>
      </p>
      {requested && <p className="order-detail__muted">Gửi lúc {requested}</p>}
      <ul className="order-returns__products">
        {item.items.map((line) => (
          <li key={line.id ?? line.lineItemId}>
            {titles.get(line.lineItemId) ?? 'Sản phẩm'} × {line.quantity}
            {returnReasonLabel(line.reasonId) && ` — ${returnReasonLabel(line.reasonId)}`}
            {inspected && ` — đã nhận ${line.receivedQuantity}${line.damagedQuantity > 0 ? `, hỏng ${line.damagedQuantity}` : ''}`}
          </li>
        ))}
      </ul>
      {item.refundAmount > 0 && <p className="order-returns__refund">Đã hoàn {formatVnd(item.refundAmount)}</p>}
      {item.status === ReturnStatus.REQUESTED && (
        <button type="button" className="button button--secondary" onClick={() => onCancel(item)} disabled={busy} aria-label={`Hủy yêu cầu trả hàng${item.displayId ? ` #${item.displayId}` : ''}`}>
          Hủy yêu cầu
        </button>
      )}
    </li>
  );
}

/**
 * @param {object} props
 * @param {ReturnType<import('@mnd-market/shared-logic').useOrderReturns>} props.flow
 * @param {boolean} props.canRequest the order status allows a request and its window is not closed (ADR-029 D1, ADR-035 D3)
 * @param {{ state: 'none'|'open'|'closed', remainingMs: number|null }} [props.window] the return window the store sent (ADR-035 D3)
 * @param {Array<{ lineItemId: string, title: string, variantTitle: string|null, remaining: number }>} props.lines returnable lines
 * @param {Map<string, string>} props.titles line ID → name, for the returns list
 */
export function OrderReturns({ flow, canRequest, lines, titles, window: returnWindow = null }) {
  const closedWindow = returnWindow?.state === 'closed';
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(null);
  if (!flow.enabled) return null;
  const windowClosed = flow.requestProblem === 'windowClosed';
  const shown = open && !windowClosed;
  const confirmCancel = async () => {
    const target = confirming;
    setConfirming(null);
    try {
      await flow.cancel(target.id);
    } catch {
      // The problem is shown from `flow.cancelProblem`.
    }
  };
  let body;
  if (flow.isLoading) body = <LoadingState label="Đang tải yêu cầu trả hàng…" />;
  else if (flow.error) body = <ErrorState error={flow.error} onRetry={flow.onRetry} />;
  else {
    if (!canRequest && flow.returns.length === 0 && !closedWindow) return null;
    body = (
      <>
        {flow.returns.length > 0 && (
          <ul className="order-returns__list">
            {flow.returns.map((item) => (
              <ReturnItem key={item.id} item={item} titles={titles} busy={flow.canceling} onCancel={(target) => { flow.resetCancel(); setConfirming(target); }} />
            ))}
          </ul>
        )}
        {flow.cancelProblem && (
          <p className="rating-input__error" role="alert">
            {PROBLEMS[flow.cancelProblem] ?? PROBLEMS.failed}
          </p>
        )}
        {flow.returns.length > 0 && <p className="order-detail__muted">Tiền được hoàn về phương thức thanh toán ban đầu sau khi gian hàng kiểm hàng trả lại.</p>}
        {closedWindow && <p className="order-detail__muted">Đã hết thời hạn yêu cầu trả hàng cho đơn này.</p>}
        {canRequest && (
          <>
            <p className="order-detail__muted">
              {returnWindow?.state === 'open' ? `Còn ${formatDaysHoursLeft(returnWindow.remainingMs)} để yêu cầu trả hàng.` : `Bạn có thể yêu cầu trả hàng trong ${RETURN_WINDOW_DAYS} ngày kể từ ngày nhận hàng.`}
            </p>
            {windowClosed && (
              <p className="rating-input__error" role="alert">
                {PROBLEMS.windowClosed}
              </p>
            )}
            {lines.length === 0 ? (
              <p className="order-detail__muted">Bạn đã gửi yêu cầu trả hàng cho tất cả sản phẩm.</p>
            ) : shown ? (
              <RequestForm lines={lines} flow={flow} onDone={() => { setOpen(false); flow.resetRequest(); }} />
            ) : (
              !windowClosed && (
                <button type="button" className="button button--secondary" onClick={() => setOpen(true)}>
                  <Icon name="package-variant-closed" />
                  Yêu cầu trả hàng
                </button>
              )
            )}
          </>
        )}
      </>
    );
  }
  return (
    <section className="order-detail__section order-returns" aria-labelledby={titleId}>
      <h2 id={titleId} className="order-detail__heading">
        Trả hàng
      </h2>
      {body}
      <ConfirmDialog open={confirming !== null} title="Hủy yêu cầu trả hàng?" description="Gian hàng sẽ không nhận hàng trả cho yêu cầu này nữa." confirmLabel="Hủy yêu cầu" cancelLabel="Giữ yêu cầu" destructive onConfirm={confirmCancel} onCancel={() => setConfirming(null)} />
    </section>
  );
}

/**
 * The returns of one order as small lines inside an order-list row (ADR-035 D1): "Yêu cầu trả hàng #7" and the status. Nothing when the
 * order has no return. Presentational: the app reads them with `useOrderReturnList`.
 * @param {{ returns?: Array<{ id: string, displayId: string|null, status: string }> }} props
 */
export function OrderReturnBadges({ returns }) {
  if (!returns?.length) return null;
  return (
    <span className="order-row__returns">
      {returns.map((item) => (
        <span key={item.id} className="order-row__return">
          <span>{item.displayId ? `Yêu cầu trả hàng #${item.displayId}` : 'Yêu cầu trả hàng'}</span>
          <span className={`order-returns__status order-returns__status--${item.status}`}>{returnStatusLabel(item.status)}</span>
        </span>
      ))}
    </span>
  );
}
