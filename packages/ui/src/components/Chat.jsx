// The chat with a stall on an order (Storefront SAD §4 J7; ADR-025 D6; user decision 2026-12-03 (decision 24), M2-M5).
// Presentational: the apps call shared-logic `useOrderChat` and pass its result in. One conversation per order, only the
// buyer starts it, text only, a report action on the stall's messages, and a notice that the transcript is kept 90 days
// after the order closes. Contract: the built backend ADR-084 routes (see shared-logic `chat/chat.js`).
// Message text is shown as plain text and is never logged or stored here.
import { CHAT_NOTE_MAX, CHAT_REPORT_REASONS, CHAT_RETENTION_DAYS, CHAT_TEXT_MAX, formatMarketDateTime } from '@mnd-market/shared-logic';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon, Spinner } from './Icon.jsx';
import { trapTab, useModalDialog } from './modal-dialog.js';
import { ErrorState, LoadingState } from './states.jsx';

const PROBLEMS = {
  ended: 'Không thể mở cuộc trò chuyện cho đơn hàng này vì đã quá thời gian lưu.',
  closed: 'Đơn hàng đã đóng nên bạn không gửi thêm tin nhắn được. Bạn vẫn xem lại được cuộc trò chuyện.',
  notFound: 'Không tìm thấy đơn hàng hoặc cuộc trò chuyện này trong tài khoản của bạn.',
  ownMessage: 'Chỉ báo cáo được tin nhắn của gian hàng, không báo cáo được tin nhắn của bạn.',
  tooFast: 'Bạn gửi hơi nhanh. Vui lòng đợi một chút rồi thử lại.',
  signIn: 'Vui lòng đăng nhập lại để trò chuyện.',
  invalid: `Tin nhắn cần từ 1 đến ${CHAT_TEXT_MAX} ký tự.`,
  failed: 'Chưa thực hiện được. Vui lòng thử lại.',
};

/** The report dialog for one message of the stall: a reason (required) and an optional note. */
function ReportDialog({ busy, problem, onSubmit, onCancel }) {
  const dialogRef = useRef(null);
  const firstRef = useRef(null);
  const ids = useId();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  useModalDialog(dialogRef, firstRef);
  const submit = (event) => {
    event.preventDefault();
    if (!reason) {
      setError('Vui lòng chọn lý do.');
      return;
    }
    setError(null);
    onSubmit({ reason, note });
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
        <h2 id={`${ids}-title`} className="confirm-dialog__title">
          Báo cáo tin nhắn
        </h2>
        <p className="order-detail__muted">Nhân viên của chợ sẽ xem xét tin nhắn này.</p>
        <fieldset className="rating-input">
          <legend className="rating-input__legend">Lý do</legend>
          {CHAT_REPORT_REASONS.map((r, index) => (
            <label key={r.value} className="review-report__reason">
              <input ref={index === 0 ? firstRef : undefined} type="radio" name={`${ids}-reason`} value={r.value} checked={reason === r.value} onChange={() => { setReason(r.value); setError(null); }} disabled={busy} />
              {r.label}
            </label>
          ))}
        </fieldset>
        <div className="review-form__field">
          <label htmlFor={`${ids}-note`}>
            Ghi chú <span className="rating-input__optional">(không bắt buộc)</span>
          </label>
          <textarea id={`${ids}-note`} className="review-form__input" rows={3} maxLength={CHAT_NOTE_MAX} value={note} onChange={(event) => setNote(event.target.value)} disabled={busy} />
        </div>
        {(error || problem) && (
          <p className="rating-input__error" role="alert">
            {error ?? PROBLEMS[problem] ?? PROBLEMS.failed}
          </p>
        )}
        <div className="confirm-dialog__actions">
          <button type="button" className="button button--secondary" onClick={onCancel} disabled={busy}>
            Hủy
          </button>
          <button type="submit" className="button button--primary" disabled={busy}>
            {busy ? 'Đang gửi…' : 'Gửi báo cáo'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Message({ message, reported, onReport }) {
  const own = message.sender === 'buyer';
  const time = formatMarketDateTime(message.createdAt);
  return (
    <li className={`chat-message chat-message--${own ? 'own' : 'stall'}`} data-message-id={message.id}>
      <p className="chat-message__meta">
        <strong>{own ? 'Bạn' : 'Gian hàng'}</strong>
        {time && <span>{time}</span>}
      </p>
      <p className="chat-message__text">{message.text}</p>
      {!own &&
        (reported ? (
          <span className="order-detail__muted">Đã báo cáo</span>
        ) : (
          <button type="button" className="button button--secondary chat-message__report" aria-label={`Báo cáo tin nhắn của gian hàng lúc ${time}`} onClick={() => onReport(message)}>
            Báo cáo
          </button>
        ))}
    </li>
  );
}

/**
 * @param {{ chat: ReturnType<import('@mnd-market/shared-logic').useOrderChat> }} props
 */
export function OrderChat({ chat }) {
  const titleId = useId();
  const inputId = useId();
  const [draft, setDraft] = useState('');
  const [reporting, setReporting] = useState(null);
  const listRef = useRef(null);
  const anchorRef = useRef(null);
  // After older messages are put above, scroll by how far the message that was first has moved, so the buyer keeps their place.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    anchorRef.current = null;
    const element = [...(listRef.current?.children ?? [])].find((li) => li.dataset.messageId === anchor.id);
    const moved = element ? element.getBoundingClientRect().top - anchor.top : 0;
    if (moved) window.scrollBy(0, moved);
  }, [chat.messages]);
  if (!chat.enabled) return null;
  const readOlder = async () => {
    const first = listRef.current?.firstElementChild;
    anchorRef.current = first ? { id: first.dataset.messageId, top: first.getBoundingClientRect().top } : null;
    try {
      await chat.loadOlder();
    } catch {
      anchorRef.current = null; // the problem is shown from `chat.olderProblem`
    }
  };
  const notice = (
    <p className="order-detail__muted chat__notice">
      Cuộc trò chuyện được lưu {CHAT_RETENTION_DAYS} ngày sau khi đơn hàng đóng, sau đó sẽ bị xóa. Chỉ gửi văn bản và đừng chia sẻ số điện thoại hay thông tin cá nhân khác. Bạn có thể báo cáo tin nhắn không phù hợp của gian hàng.
    </p>
  );
  const send = async (event) => {
    event.preventDefault();
    try {
      await chat.send(draft);
      setDraft('');
    } catch {
      // The problem is shown from `chat.sendProblem`; the draft stays.
    }
  };
  const submitReport = async (input) => {
    try {
      await chat.report(reporting.id, input);
      setReporting(null);
    } catch {
      // The problem is shown in the dialog from `chat.reportProblem`.
    }
  };
  const closeReport = () => {
    setReporting(null);
    chat.resetReport();
  };
  let body;
  if (chat.isLoading) body = <LoadingState label="Đang tải cuộc trò chuyện…" />;
  else if (chat.error) body = <ErrorState error={chat.error} onRetry={chat.onRetry} />;
  else if (!chat.conversation) {
    body = (
      <>
        <p>Bạn có thể nhắn cho gian hàng về đơn hàng này. Gian hàng chỉ trả lời sau khi bạn gửi tin nhắn đầu tiên.</p>
        <button type="button" className="button button--primary" onClick={() => chat.start().catch(() => {})} disabled={chat.starting}>
          {chat.starting ? <Spinner /> : <Icon name="message-text-outline" />}
          Bắt đầu trò chuyện
        </button>
        {chat.startProblem && (
          <p className="rating-input__error" role="alert">
            {PROBLEMS[chat.startProblem] ?? PROBLEMS.failed}
          </p>
        )}
      </>
    );
  } else {
    const over = draft.trim().length > CHAT_TEXT_MAX;
    body = (
      <>
        {chat.messages.length === 0 ? (
          <p className="order-detail__muted">Chưa có tin nhắn. Hãy gửi tin nhắn đầu tiên.</p>
        ) : (
          <>
            {chat.hasOlder && (
              <div className="chat-older">
                <button type="button" className="button button--secondary" onClick={readOlder} disabled={chat.loadingOlder}>
                  {chat.loadingOlder ? <Spinner /> : <Icon name="chevron-up" />}
                  Xem tin nhắn cũ hơn
                </button>
                {chat.olderProblem && (
                  <p className="rating-input__error" role="alert">
                    {PROBLEMS[chat.olderProblem] ?? PROBLEMS.failed}
                  </p>
                )}
              </div>
            )}
            <ul ref={listRef} className="chat-messages" aria-label="Tin nhắn">
              {chat.messages.map((message) => (
                <Message key={message.id} message={message} reported={chat.reported[message.id] === true} onReport={setReporting} />
              ))}
            </ul>
          </>
        )}
        <form className="chat-composer" onSubmit={send} noValidate>
          <label htmlFor={inputId}>Tin nhắn</label>
          <textarea id={inputId} className="review-form__input" rows={3} value={draft} onChange={(event) => setDraft(event.target.value)} disabled={chat.sending} aria-describedby={`${inputId}-count`} />
          <p id={`${inputId}-count`} className="order-detail__muted" aria-live="off">
            {draft.trim().length}/{CHAT_TEXT_MAX}
          </p>
          <button type="submit" className="button button--primary" disabled={chat.sending || draft.trim() === '' || over}>
            {chat.sending ? <Spinner /> : <Icon name="send" />}
            Gửi
          </button>
          {chat.sendProblem && (
            <p className="rating-input__error" role="alert">
              {PROBLEMS[chat.sendProblem] ?? PROBLEMS.failed}
            </p>
          )}
        </form>
      </>
    );
  }
  return (
    <section className="order-chat" aria-labelledby={titleId}>
      <h2 id={titleId} className="order-chat__title">
        Trò chuyện với gian hàng
      </h2>
      {notice}
      {body}
      {reporting && <ReportDialog busy={chat.reporting} problem={chat.reportProblem} onSubmit={submitReport} onCancel={closeReport} />}
    </section>
  );
}
