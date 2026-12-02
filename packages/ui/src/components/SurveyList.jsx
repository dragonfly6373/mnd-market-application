// The buyer's pending surveys (Storefront SAD §4 J10, ADR-016 D2, D3, D8). Presentational: the app passes the list of
// shared-logic's `usePendingSurveyList()` and renders the router link to the answering page itself. "Bỏ qua" asks
// first. Nothing about the answers lives here.
import { SurveyProblem, surveyProblemText } from '@mnd-market/shared-logic';
import { useState } from 'react';
import { useConfirm } from './ConfirmDialog.jsx';
import { EmptyState, ErrorState, LoadingState } from './states.jsx';

const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const expiryText = (iso) => (iso ? `Hạn trả lời: ${dateFormat.format(new Date(iso))}` : null);

/**
 * @param {object} props
 * @param {Array<{ invitationId: string|null, surveyId: string, name: string, stallName: string|null, expiresAt: string|null }>} [props.items]
 *   undefined until the first read
 * @param {(item: object, content: import('react').ReactNode) => import('react').ReactNode} props.renderAnswerLink
 *   wraps the "Trả lời" label in a link to the answering page, with the class `button button--primary`
 * @param {(item: object) => Promise<{ ok: boolean, problem: string|null }>} props.dismiss
 */
export function SurveyList({ items, complete, isLoading, error, onRetry, dismissingId, dismiss, renderAnswerLink, emptyAction }) {
  const [confirm, dialog] = useConfirm();
  const [problem, setProblem] = useState(null);
  if (isLoading) return <LoadingState label="Đang tải khảo sát…" />;
  if (error && !items?.length) return <ErrorState error={error} onRetry={onRetry} />;

  async function skip(item) {
    const sure = await confirm({ title: 'Bỏ qua khảo sát?', description: 'Bạn sẽ không nhận lại khảo sát này.', confirmLabel: 'Bỏ qua', cancelLabel: 'Giữ lại', destructive: true });
    if (!sure) return;
    setProblem(null);
    const result = await dismiss(item);
    if (!result.ok) setProblem(result.problem);
  }

  return (
    <div className="survey-list">
      {!complete && (
        <p className="seller-rating__problem" role="status">
          Chưa tải đủ danh sách khảo sát.{' '}
          <button type="button" className="button button--secondary" onClick={onRetry}>Thử lại</button>
        </p>
      )}
      {!items?.length ? (
        <EmptyState icon="clipboard-text-outline" title="Bạn chưa có khảo sát nào" description="Khảo sát về đơn hàng đã giao sẽ hiện ở đây." action={emptyAction} />
      ) : (
        <ul className="survey-list__items" aria-label="Khảo sát">
          {items.map((item) => {
            const busy = dismissingId === item.invitationId && item.invitationId !== null;
            const expiry = expiryText(item.expiresAt);
            return (
              <li key={item.invitationId ?? item.surveyId} className="survey-item">
                <h2 className="survey-item__name">{item.name}</h2>
                {item.stallName && <p className="survey-item__meta">{item.stallName}</p>}
                {expiry && <p className="survey-item__meta">{expiry}</p>}
                <div className="seller-rating__actions">
                  {renderAnswerLink(item, 'Trả lời')}
                  {item.invitationId && (
                    <button type="button" className="button button--secondary" onClick={() => skip(item)} disabled={busy} aria-label={`Bỏ qua khảo sát ${item.name}`}>
                      Bỏ qua
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {problem && (
        <p className="seller-rating__problem" role="alert">
          {problem === SurveyProblem.CHANGED || problem === SurveyProblem.CLOSED ? 'Khảo sát này đã trả lời hoặc đã hết hạn. Danh sách đã được cập nhật.' : surveyProblemText(problem)}
        </p>
      )}
      {dialog}
    </div>
  );
}
