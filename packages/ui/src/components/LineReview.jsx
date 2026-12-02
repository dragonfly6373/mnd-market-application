// Reviewing one purchased line of a completed order (Storefront SAD §4 J9, ADR-015 D5, D6, D9). Presentational:
// the apps pass the flow of shared-logic's `useLineReviewFlow()` in. The backend decides whether the line was
// delivered (`422`); the review text is never logged or stored by the client.
import { BODY_MAX, BODY_MIN, FeedbackProblem, TITLE_MAX, feedbackProblemText, validateReview } from '@mnd-market/shared-logic';
import { useId, useState } from 'react';
import { useConfirm } from './ConfirmDialog.jsx';
import { Stars } from './Rating.jsx';
import { RatingInput } from './SellerRating.jsx';
import { useOnline } from './use-online.js';

function ReviewForm({ initial, dish, busy, disabled, onSubmit, onCancel, submitLabel }) {
  const ids = useId();
  const [rating, setRating] = useState(initial?.rating ?? null);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [errors, setErrors] = useState({});
  const length = body.trim().length;
  const submit = (event) => {
    event.preventDefault();
    const checked = validateReview({ rating, title, body });
    setErrors(checked.ok ? {} : checked.errors);
    if (checked.ok) onSubmit(checked.value);
  };
  return (
    <form className="review-form" onSubmit={submit} noValidate aria-label={`Đánh giá ${dish}`}>
      <RatingInput legend="Số sao" value={rating} onChange={(v) => { setRating(v); setErrors((e) => ({ ...e, rating: undefined })); }} disabled={busy} error={errors.rating ?? null} />
      <div className="review-form__field">
        <label htmlFor={`${ids}-title`}>
          Tiêu đề <span className="rating-input__optional">(không bắt buộc)</span>
        </label>
        <input id={`${ids}-title`} className="review-form__input" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} disabled={busy} aria-invalid={errors.title ? 'true' : undefined} />
        {errors.title && <p className="rating-input__error" role="alert">{errors.title}</p>}
      </div>
      <div className="review-form__field">
        <label htmlFor={`${ids}-body`}>Nội dung</label>
        <textarea id={`${ids}-body`} className="review-form__input" rows={4} value={body} onChange={(e) => setBody(e.target.value)} disabled={busy} aria-invalid={errors.body ? 'true' : undefined} aria-describedby={`${ids}-count`} />
        <p id={`${ids}-count`} className="review-form__count">
          {length}/{BODY_MAX} ký tự (tối thiểu {BODY_MIN})
        </p>
        {errors.body && <p className="rating-input__error" role="alert">{errors.body}</p>}
      </div>
      <div className="seller-rating__actions">
        <button type="submit" className="button button--primary" disabled={busy || disabled}>
          {busy ? 'Đang gửi…' : submitLabel}
        </button>
        <button type="button" className="button button--secondary" onClick={onCancel} disabled={busy}>
          Hủy
        </button>
      </div>
    </form>
  );
}

/**
 * The review control under one order line: "Viết đánh giá" when there is none; the stars, text, "Sửa" and "Xóa" when
 * there is one; a notice when it is hidden. `flow` is the shape of `useLineReviewFlow()`; `dish` names the line for
 * assistive technology.
 */
export function LineReview({ flow, dish }) {
  const [open, setOpen] = useState(false);
  const [confirm, dialog] = useConfirm();
  const online = useOnline();
  const { review } = flow;

  async function save(fields) {
    const ok = review ? await flow.edit(fields) : await flow.submit(fields);
    if (ok) setOpen(false);
  }
  async function remove() {
    const sure = await confirm({ title: 'Xóa đánh giá món?', description: 'Đánh giá của bạn sẽ không còn hiển thị. Bạn có thể viết lại sau.', confirmLabel: 'Xóa đánh giá', cancelLabel: 'Giữ lại', destructive: true });
    if (sure) await flow.withdraw();
  }

  let body;
  if (open) {
    body = <ReviewForm key={review?.version ?? 'new'} initial={review} dish={dish} busy={flow.busy} disabled={!online} onSubmit={save} onCancel={() => { setOpen(false); flow.clearProblem(); }} submitLabel={review ? 'Lưu thay đổi' : 'Gửi đánh giá'} />;
  } else if (!review) {
    body = (
      <button type="button" className="button button--secondary" onClick={() => setOpen(true)} aria-label={`Viết đánh giá cho ${dish}`}>
        Viết đánh giá
      </button>
    );
  } else if (review.status === 'hidden') {
    body = <p className="order-detail__muted">{feedbackProblemText(FeedbackProblem.HIDDEN)}</p>;
  } else {
    body = (
      <div className="line-review__done">
        <p className="line-review__rating">
          <Stars value={review.rating} />
          <span className="visually-hidden">Bạn đánh giá {review.rating} trên 5</span>
          {review.title && <strong>{review.title}</strong>}
        </p>
        <p className="line-review__body">{review.body}</p>
        <div className="seller-rating__actions">
          <button type="button" className="button button--secondary" onClick={() => setOpen(true)} disabled={flow.busy} aria-label={`Sửa đánh giá ${dish}`}>
            Sửa
          </button>
          <button type="button" className="button button--secondary" onClick={remove} disabled={flow.busy} aria-label={`Xóa đánh giá ${dish}`}>
            Xóa
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="line-review">
      {body}
      {!online && open && <p className="order-detail__muted" role="status">Bạn đang ngoại tuyến.</p>}
      {flow.problem && (
        <p className="seller-rating__problem" role="alert">
          {feedbackProblemText(flow.problem)}
        </p>
      )}
      {dialog}
    </div>
  );
}
