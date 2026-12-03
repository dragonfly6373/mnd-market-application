// The answered surveys, the shared results and "my answers" (Storefront SAD §4 J10, ADR-016 D10, D11). Presentational:
// the apps pass the flows of shared-logic's `useAnsweredHistory()`, `useSurveyResultsView()`, `useOwnResponse()` and
// `useReceiptLookup()`. Nothing is stored or logged here; stored answers show only while their panel is open.
import { historyProblemText, surveyProblemText } from '@mnd-market/shared-logic';
import { useId, useState } from 'react';
import { useConfirm } from './ConfirmDialog.jsx';
import { RewardCode } from './RewardCode.jsx';
import { EmptyState, ErrorState, LoadingState } from './states.jsx';

const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const dayText = (iso) => (iso ? dateFormat.format(new Date(`${iso}T00:00:00+07:00`)) : null);
const problemText = (problem) => historyProblemText(problem) ?? surveyProblemText(problem);

function Answers({ answers }) {
  if (!answers.length) return <p className="order-detail__muted">Không có câu trả lời nào được lưu.</p>;
  return (
    <dl className="survey-answers">
      {answers.map((a) => (
        <div key={a.questionKey} className="survey-answers__row">
          <dt>{a.label}</dt>
          <dd>{a.shown}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "Câu trả lời của tôi" of one answered survey; `own` is the shape of `useOwnResponse()`. */
export function OwnAnswers({ own, name }) {
  const [confirm, dialog] = useConfirm();
  async function withdraw() {
    const sure = await confirm({ title: 'Rút lại câu trả lời?', description: 'Câu trả lời của bạn sẽ bị xóa khỏi khảo sát này.', confirmLabel: 'Rút lại', cancelLabel: 'Giữ lại', destructive: true });
    if (sure) await own.withdraw();
  }
  return (
    <div className="survey-own">
      {own.status === 'open' ? (
        <>
          <Answers answers={own.answers} />
          <div className="seller-rating__actions">
            <button type="button" className="button button--secondary" onClick={own.close}>Đóng</button>
            <button type="button" className="button button--secondary" onClick={withdraw} aria-label={`Rút lại câu trả lời ${name}`}>Rút lại</button>
          </div>
        </>
      ) : (
        <button type="button" className="button button--secondary" onClick={own.open} disabled={own.status === 'loading'} aria-label={`Xem câu trả lời của tôi ${name}`}>
          {own.status === 'loading' ? 'Đang tải…' : 'Câu trả lời của tôi'}
        </button>
      )}
      {own.problem && <p className="seller-rating__problem" role="alert">{problemText(own.problem)}</p>}
      {dialog}
    </div>
  );
}

/**
 * The answered history. `renderResultsLink(item, label)` returns the router link to the results page; `renderOwn(item)`
 * returns the `OwnAnswers` of the item (a component of the app calls `useOwnResponse()`, since ui holds no hooks of shared-logic).
 * @param {object} props
 * @param {object} props.history the shape of `useAnsweredHistory()`
 */
export function AnsweredSurveys({ history, renderResultsLink, renderOwn }) {
  if (history.isLoading) return <LoadingState label="Đang tải khảo sát đã trả lời…" />;
  if (history.error && !history.items?.length) return <ErrorState error={history.error} onRetry={history.onRetry} />;
  if (!history.items?.length) return <EmptyState icon="clipboard-text-outline" title="Bạn chưa trả lời khảo sát nào" description="Khảo sát bạn đã trả lời sẽ hiện ở đây." />;
  return (
    <div className="survey-list">
      <ul className="survey-list__items" aria-label="Khảo sát đã trả lời">
        {history.items.map((item) => (
          <li key={item.surveyId} className="survey-item">
            <h3 className="survey-item__name">{item.name}</h3>
            {item.answeredOn && <p className="survey-item__meta">Đã trả lời ngày {dayText(item.answeredOn)}</p>}
            {item.reply && (
              <blockquote className="survey-item__reply">
                <strong>Quán phản hồi:</strong> {item.reply}
              </blockquote>
            )}
            <RewardCode reward={item.reward} name={item.name} onCheck={history.onRetry} checking={history.isFetching} />
            <div className="seller-rating__actions">
              {item.resultsAvailable && renderResultsLink(item, 'Xem kết quả')}
            </div>
            {renderOwn(item)}
          </li>
        ))}
      </ul>
      {history.pages > 1 && (
        <nav className="survey-pager" aria-label="Trang khảo sát đã trả lời">
          <button type="button" className="button button--secondary" onClick={history.previous ?? undefined} disabled={!history.previous}>Trang trước</button>
          <span>Trang {history.page + 1}/{history.pages}</span>
          <button type="button" className="button button--secondary" onClick={history.next ?? undefined} disabled={!history.next}>Trang sau</button>
        </nav>
      )}
    </div>
  );
}

/** "Xem câu trả lời của tôi" by receipt code: the code is typed, sent once, and cleared from the field. */
export function ReceiptLookup({ lookup }) {
  const id = useId();
  const [code, setCode] = useState('');
  const [confirm, dialog] = useConfirm();
  async function submit(event) {
    event.preventDefault();
    const typed = code;
    setCode('');
    await lookup.lookup(typed);
  }
  async function withdraw() {
    const sure = await confirm({ title: 'Rút lại câu trả lời?', description: 'Câu trả lời của bạn sẽ bị xóa khỏi khảo sát này.', confirmLabel: 'Rút lại', cancelLabel: 'Giữ lại', destructive: true });
    if (sure) await lookup.withdraw();
  }
  return (
    <section className="survey-lookup" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="survey-order-card__title">Xem câu trả lời của tôi</h2>
      {lookup.status === 'open' ? (
        <>
          {lookup.surveyName && <p className="survey-item__meta">{lookup.surveyName}</p>}
          <Answers answers={lookup.answers} />
          <div className="seller-rating__actions">
            <button type="button" className="button button--secondary" onClick={lookup.close}>Đóng</button>
            <button type="button" className="button button--secondary" onClick={withdraw}>Rút lại câu trả lời</button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="survey-lookup__form" noValidate>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-code`}>Mã biên nhận</label>
            <input id={`${id}-code`} className="field__input" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck="false" disabled={lookup.status === 'loading'} />
          </div>
          <button type="submit" className="button button--secondary" disabled={lookup.status === 'loading' || !code.trim()}>
            {lookup.status === 'loading' ? 'Đang tìm…' : 'Xem'}
          </button>
        </form>
      )}
      {lookup.status === 'withdrawn' && <p className="order-detail__muted" role="status">Đã rút lại câu trả lời của bạn.</p>}
      {lookup.problem && <p className="seller-rating__problem" role="alert">{problemText(lookup.problem)}</p>}
      {dialog}
    </section>
  );
}

const NOT_ENOUGH = 'Chưa đủ câu trả lời để hiển thị';
const optionLabel = (value) => value;

function QuestionResult({ question, label }) {
  if (question.suppressed) {
    return (
      <li className="survey-result">
        <h3 className="survey-item__name">{label}</h3>
        <p className="order-detail__muted">{NOT_ENOUGH}</p>
      </li>
    );
  }
  return (
    <li className="survey-result">
      <h3 className="survey-item__name">{label}</h3>
      {question.answered !== null && <p className="survey-item__meta">{question.answered} câu trả lời</p>}
      {question.nps !== null && <p>Điểm giới thiệu (NPS): <strong>{question.nps}</strong></p>}
      {question.csat !== null && <p>Tỉ lệ hài lòng: <strong>{question.csat}%</strong></p>}
      {question.mean !== null && <p>Điểm trung bình: <strong>{question.mean}</strong></p>}
      {question.distribution.length > 0 && (
        <ul className="survey-distribution" aria-label={`Phân bố câu trả lời ${label}`}>
          {question.distribution.map((b) => (
            <li key={b.value}>
              <span>{optionLabel(b.value)}</span>
              <span>{b.suppressed || b.count === null ? '—' : b.count}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** The results the backend shares with a respondent: aggregates only (ADR-016 D10). `view` is `useSurveyResultsView()`. */
export function SurveyResults({ view }) {
  if (view.isLoading) return <LoadingState label="Đang tải kết quả…" />;
  if (view.notFound) return <EmptyState icon="clipboard-text-outline" title="Chưa có kết quả để xem" description="Kết quả chỉ hiện sau khi bạn đã trả lời và đủ người tham gia." />;
  if (view.error) return <ErrorState error={view.error} onRetry={view.onRetry} />;
  const { results } = view;
  if (!results || results.suppressed) return <EmptyState icon="clipboard-text-outline" title={NOT_ENOUGH} description="Kết quả sẽ hiện khi có đủ câu trả lời." />;
  return (
    <div className="survey-list">
      {results.responseCount !== null && <p className="survey-item__meta">{results.responseCount} người đã trả lời</p>}
      <ul className="survey-list__items" aria-label="Kết quả khảo sát">
        {results.questions.map((q) => <QuestionResult key={q.key} question={q} label={view.labelOf(q.key)} />)}
      </ul>
      {results.featuredAnswers.length > 0 && (
        <section aria-label="Ý kiến nổi bật">
          <h2 className="survey-order-card__title">Ý kiến nổi bật</h2>
          <ul className="survey-list__items">
            {results.featuredAnswers.map((f) => <li key={`${f.questionKey}-${f.text}`} className="survey-item"><blockquote className="survey-item__reply">{f.text}</blockquote></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
