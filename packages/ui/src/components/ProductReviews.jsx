// Public reviews of one product on the stall page (Storefront SAD §4 J9, ADR-015 D7, D8). The button opens a panel
// under the product card; nothing is read until then (the ADR-001 D14 budget). Presentational: `ProductReviews`
// calls the `usePanel` hook it is given (shared-logic useProductReviewsPanel; ui may not import hooks) once opened and hands its result to `ReviewsPanel`. The contract
// carries no reviewer name or ID, so none is shown; review text and report notes are never stored or logged.
import { FeedbackProblem, NOTE_MAX, REPORT_REASONS, REVIEW_SORTS, feedbackProblemText } from '@mnd-market/shared-logic';
import { useCallback, useId, useRef, useState } from 'react';
import { Stars, formatAverage } from './Rating.jsx';
import { trapTab, useModalDialog } from './modal-dialog.js';
import { useOnline } from './use-online.js';

const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const dateText = (iso) => (iso ? dateFormat.format(new Date(iso)) : null);

/** The report dialog: a reason (required) and an optional note, in a native modal dialog. */
function ReportDialog({ dish, busy, problem, onSubmit, onCancel }) {
  const dialogRef = useRef(null);
  const firstRef = useRef(null);
  const ids = useId();
  const [reasonCode, setReasonCode] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  useModalDialog(dialogRef, firstRef);
  const submit = (event) => {
    event.preventDefault();
    if (!reasonCode) {
      setError('Vui lòng chọn lý do.');
      return;
    }
    setError(null);
    onSubmit({ reasonCode, note });
  };
  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-modal="true"
      aria-labelledby={`${ids}-title`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
          return;
        }
        trapTab(event, dialogRef.current);
      }}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onCancel();
      }}
    >
      <form className="confirm-dialog__panel review-report" onSubmit={submit} noValidate>
        <h2 id={`${ids}-title`} className="confirm-dialog__title">Báo cáo đánh giá</h2>
        <p className="order-detail__muted">Đánh giá về {dish}. Bạn cho biết lý do để chúng tôi xem xét.</p>
        <fieldset className="rating-input">
          <legend className="rating-input__legend">Lý do</legend>
          {REPORT_REASONS.map((reason, index) => (
            <label key={reason.value} className="review-report__reason">
              <input ref={index === 0 ? firstRef : undefined} type="radio" name={`${ids}-reason`} value={reason.value} checked={reasonCode === reason.value} onChange={() => { setReasonCode(reason.value); setError(null); }} disabled={busy} />
              {reason.label}
            </label>
          ))}
        </fieldset>
        <div className="review-form__field">
          <label htmlFor={`${ids}-note`}>
            Ghi chú <span className="rating-input__optional">(không bắt buộc)</span>
          </label>
          <textarea id={`${ids}-note`} className="review-form__input" rows={3} maxLength={NOTE_MAX} value={note} onChange={(event) => setNote(event.target.value)} disabled={busy} />
        </div>
        {(error || problem) && (
          <p className="rating-input__error" role="alert">
            {error ?? (problem === FeedbackProblem.ALREADY_DONE ? 'Bạn đã báo cáo đánh giá này.' : feedbackProblemText(problem))}
          </p>
        )}
        <div className="confirm-dialog__actions">
          <button type="button" className="button button--secondary" onClick={onCancel} disabled={busy}>Hủy</button>
          <button type="submit" className="button button--primary" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi báo cáo'}</button>
        </div>
      </form>
    </dialog>
  );
}

function ReviewItem({ review, panel, canAct, online, onReport }) {
  const problem = panel.problems[review.id] ?? null;
  const busy = panel.busyId === review.id;
  const sent = panel.reported[review.id] === true;
  const published = dateText(review.publishedAt);
  return (
    <li className="product-review">
      <p className="product-review__head">
        <Stars value={review.rating} />
        <span className="visually-hidden">{review.rating} trên 5 sao</span>
        {review.title && <strong>{review.title}</strong>}
      </p>
      <p className="product-review__meta">
        {review.verifiedPurchase && <span className="badge badge--open">Đã mua hàng</span>}
        {published && <span>{published}</span>}
        {review.edited && <span>Đã chỉnh sửa</span>}
      </p>
      <p className="product-review__body">{review.body}</p>
      {review.storeReply && (
        <blockquote className="product-review__reply">
          <strong>Phản hồi từ quán</strong>
          <p>{review.storeReply.body}</p>
        </blockquote>
      )}
      {canAct ? (
        <div className="product-review__actions">
          <button type="button" className="button button--secondary" aria-pressed={review.voted} onClick={() => panel.toggleVote(review)} disabled={busy || !online}>
            Hữu ích ({review.helpfulCount})
          </button>
          {sent ? (
            <span className="order-detail__muted">Đã báo cáo</span>
          ) : (
            <button type="button" className="button button--secondary" onClick={() => onReport(review)} disabled={busy || !online}>Báo cáo</button>
          )}
        </div>
      ) : (
        <p className="product-review__meta">Hữu ích ({review.helpfulCount})</p>
      )}
      {problem && <p className="seller-rating__problem" role="alert">{feedbackProblemText(problem)}</p>}
    </li>
  );
}

/** The panel's content for one `useProductReviewsPanel()` result; `signIn` replaces the actions for a signed-out buyer. */
export function ReviewsPanel({ panel, dish, signedIn, signIn = null }) {
  const [target, setTarget] = useState(null);
  const [reportProblem, setReportProblem] = useState(null);
  const [reporting, setReporting] = useState(false);
  const online = useOnline();
  const summary = panel.summary;
  const sortId = useId();

  const send = useCallback(async (input) => {
    setReporting(true);
    setReportProblem(null);
    const result = await panel.report(target.id, input);
    setReporting(false);
    if (result.ok || result.problem === FeedbackProblem.ALREADY_DONE) setTarget(null);
    else setReportProblem(result.problem);
  }, [panel, target]);

  let body;
  if (panel.isLoading) body = <p className="order-detail__muted" role="status">Đang tải đánh giá…</p>;
  else if (panel.error) {
    body = (
      <p className="seller-rating__problem" role="alert">
        Chưa tải được đánh giá.{' '}
        <button type="button" className="button button--secondary" onClick={panel.retry}>Thử lại</button>
      </p>
    );
  } else if (panel.reviews.length === 0) body = <p className="order-detail__muted">Chưa có đánh giá</p>;
  else {
    body = (
      <>
        <ul className="product-reviews__list" aria-label={`Đánh giá ${dish}`}>
          {panel.reviews.map((review) => (
            <ReviewItem key={review.id} review={review} panel={panel} canAct={signedIn} online={online} onReport={(r) => { setReportProblem(null); setTarget(r); }} />
          ))}
        </ul>
        {panel.hasMore && (
          <button type="button" className="button button--secondary" onClick={panel.loadMore} disabled={panel.isLoadingMore}>
            {panel.isLoadingMore ? 'Đang tải…' : 'Xem thêm'}
          </button>
        )}
        {!signedIn && signIn}
      </>
    );
  }
  return (
    <div className="product-reviews__panel">
      {summary && summary.count > 0 && summary.average !== null && (
        <p className="product-reviews__summary">
          <Stars value={summary.average} />
          <span>{formatAverage(summary.average)} trên 5, {summary.count} đánh giá</span>
        </p>
      )}
      <div className="review-form__field">
        <label htmlFor={sortId}>Sắp xếp</label>
        <select id={sortId} className="review-form__input" value={panel.sort} onChange={(event) => panel.setSort(event.target.value)}>
          {REVIEW_SORTS.map((sort) => (
            <option key={sort.value} value={sort.value}>{sort.label}</option>
          ))}
        </select>
      </div>
      {body}
      {target && <ReportDialog dish={dish} busy={reporting} problem={reportProblem} onSubmit={send} onCancel={() => setTarget(null)} />}
    </div>
  );
}

function OpenReviews({ productId, usePanel, dish, signedIn, signIn }) {
  const panel = usePanel(productId);
  return <ReviewsPanel panel={panel} dish={dish} signedIn={signedIn} signIn={signIn} />;
}

/**
 * "Xem đánh giá" under a product card; the panel opens on tap and reads the summary and the first page only then.
 * `signedIn` shows the helpful and report buttons; otherwise `signIn` (the app's sign-in link) is shown.
 */
export function ProductReviews({ productId, usePanel, dish, signedIn, signIn = null }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="product-reviews">
      <button type="button" className="button button--secondary" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((value) => !value)} aria-label={`${open ? 'Ẩn' : 'Xem'} đánh giá ${dish}`}>
        {open ? 'Ẩn đánh giá' : 'Xem đánh giá'}
      </button>
      <div id={panelId}>{open && <OpenReviews productId={productId} usePanel={usePanel} dish={dish} signedIn={signedIn} signIn={signIn} />}</div>
    </div>
  );
}
