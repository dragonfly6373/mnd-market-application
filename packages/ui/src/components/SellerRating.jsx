// Rating the seller of a completed order (Storefront SAD §4 J9, ADR-015 D4, D9). Presentational: the apps pass
// the flow of shared-logic's `useSellerRatingFlow()` in. The backend owns the rules and every aggregate.
import { FeedbackProblem, feedbackProblemText } from '@mnd-market/shared-logic';
import { useId, useState } from 'react';
import { useConfirm } from './ConfirmDialog.jsx';
import { Icon } from './Icon.jsx';
import { Stars } from './Rating.jsx';
import { useOnline } from './use-online.js';

const STAR_LABELS = ['1 sao', '2 sao', '3 sao', '4 sao', '5 sao'];

/**
 * Five stars as a radio group named by `legend`. An optional input can be cleared with "Bỏ chọn". Each radio's
 * label is its star count, so the choice is spoken, not only coloured.
 */
export function RatingInput({ legend, value, onChange, optional = false, disabled = false, error = null }) {
  const name = useId();
  return (
    <fieldset className="rating-input" disabled={disabled} aria-invalid={error ? 'true' : undefined}>
      <legend className="rating-input__legend">
        {legend}
        {optional && <span className="rating-input__optional"> (không bắt buộc)</span>}
      </legend>
      <div className="rating-input__stars" role="radiogroup" aria-label={legend}>
        {STAR_LABELS.map((label, index) => {
          const score = index + 1;
          return (
            <label key={label} className={score <= (value ?? 0) ? 'rating-input__star rating-input__star--on' : 'rating-input__star'}>
              <input type="radio" name={name} value={score} checked={value === score} onChange={() => onChange(score)} className="rating-input__radio" />
              <Icon name={score <= (value ?? 0) ? 'star' : 'star-outline'} />
              <span className="visually-hidden">{label}</span>
            </label>
          );
        })}
      </div>
      {optional && value !== null && value !== undefined && (
        <button type="button" className="button button--link" onClick={() => onChange(null)}>
          Bỏ chọn
        </button>
      )}
      {error && <p className="rating-input__error" role="alert">{error}</p>}
    </fieldset>
  );
}

const scoreLine = (label, value) => (value ? (
  <li className="seller-rating__score">
    <span>{label}</span>
    <Stars value={value} />
    <span className="visually-hidden">{value} trên 5</span>
  </li>
) : null);

function RatingForm({ initial, delivery, busy, disabled, onSubmit, onCancel, submitLabel }) {
  const [overall, setOverall] = useState(initial?.overall ?? null);
  const [deliverySpeed, setDeliverySpeed] = useState(initial?.deliverySpeed ?? null);
  const [packaging, setPackaging] = useState(initial?.packaging ?? null);
  const [missing, setMissing] = useState(false);
  const submit = (event) => {
    event.preventDefault();
    if (overall === null) {
      setMissing(true);
      return;
    }
    onSubmit({ overall, deliverySpeed, packaging });
  };
  return (
    <form className="seller-rating__form" onSubmit={submit} noValidate>
      <RatingInput legend="Chất lượng chung" value={overall} onChange={(v) => { setOverall(v); setMissing(false); }} disabled={busy} error={missing ? 'Vui lòng chọn số sao.' : null} />
      {delivery && <RatingInput legend="Tốc độ giao hàng" value={deliverySpeed} onChange={setDeliverySpeed} optional disabled={busy} />}
      <RatingInput legend="Đóng gói" value={packaging} onChange={setPackaging} optional disabled={busy} />
      <div className="seller-rating__actions">
        <button type="submit" className="button button--primary" disabled={busy || disabled}>
          {busy ? 'Đang gửi…' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="button button--secondary" onClick={onCancel} disabled={busy}>
            Hủy
          </button>
        )}
      </div>
    </form>
  );
}

/**
 * "Đánh giá quán" for a completed order: nothing for any other order; a form when there is no rating; the
 * scores with "Sửa" and "Xóa đánh giá" when there is one; a notice for a hidden rating. `flow` is the shape of
 * `useSellerRatingFlow()`; `delivery` offers the delivery-speed score (a delivered order only).
 */
export function SellerRating({ flow, delivery = false }) {
  const headingId = useId();
  const online = useOnline();
  const [editing, setEditing] = useState(false);
  const [confirm, dialog] = useConfirm();
  if (!flow.completed) return null;
  const { rating } = flow;

  async function save(scores) {
    const ok = rating ? await flow.edit({ current: rating, scores }) : await flow.submit(scores);
    if (ok) setEditing(false);
  }
  async function remove() {
    const sure = await confirm({ title: 'Xóa đánh giá quán?', description: 'Đánh giá của bạn sẽ không còn hiển thị. Bạn có thể đánh giá lại sau.', confirmLabel: 'Xóa đánh giá', cancelLabel: 'Giữ lại', destructive: true });
    if (sure) await flow.withdraw(rating.id);
  }

  let body;
  if (flow.isLoading) body = <p className="order-detail__muted">Đang tải đánh giá…</p>;
  else if (flow.loadFailed) {
    body = (
      <p className="order-detail__muted">
        Không tải được đánh giá.{' '}
        <button type="button" className="button button--link" onClick={flow.reload}>
          Thử lại
        </button>
      </p>
    );
  } else if (rating?.status === 'hidden') body = <p className="order-detail__muted">{feedbackProblemText(FeedbackProblem.HIDDEN)}</p>;
  else if (!rating || editing) {
    body = <RatingForm key={rating?.version ?? 'new'} initial={rating} delivery={delivery} busy={flow.busy} disabled={!online} onSubmit={save} onCancel={editing ? () => { setEditing(false); flow.clearProblem(); } : null} submitLabel={rating ? 'Lưu thay đổi' : 'Gửi đánh giá'} />;
  } else {
    body = (
      <>
        <ul className="seller-rating__scores">
          {scoreLine('Chất lượng chung', rating.overall)}
          {scoreLine('Tốc độ giao hàng', rating.deliverySpeed)}
          {scoreLine('Đóng gói', rating.packaging)}
        </ul>
        <div className="seller-rating__actions">
          <button type="button" className="button button--secondary" onClick={() => setEditing(true)} disabled={flow.busy}>
            Sửa
          </button>
          <button type="button" className="button button--secondary" onClick={remove} disabled={flow.busy}>
            Xóa đánh giá
          </button>
        </div>
      </>
    );
  }

  return (
    <section className="order-detail__section seller-rating" aria-labelledby={headingId}>
      <h2 id={headingId} className="order-detail__heading">
        Đánh giá quán
      </h2>
      {body}
      {!online && <p className="order-detail__muted" role="status">Bạn đang ngoại tuyến.</p>}
      {flow.problem && (
        <p className="seller-rating__problem" role="alert">
          {feedbackProblemText(flow.problem)}
        </p>
      )}
      {dialog}
    </section>
  );
}
