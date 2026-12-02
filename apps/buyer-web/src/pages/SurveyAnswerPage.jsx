// Answering one survey (Storefront SAD §4 J10, ADR-016 D4–D7, D9, D12; E04-T03). Needs the buyer's session. The query
// string carries only the invitation ID (D13).
import { SessionStatus, signInPath, surveyPath, useSessionStore, useSurveyAnswering } from '@mnd-market/shared-logic';
import { EmptyState, Icon, SurveyForm } from '@mnd-market/ui';
import { Link, useParams, useSearchParams } from 'react-router';
import { useLeaveGuard } from '../app/use-leave-guard.js';
import { usePageTitle } from '../app/use-page-title.js';

export function SurveyAnswerPage() {
  usePageTitle('Khảo sát');
  const { surveyId } = useParams();
  const [search] = useSearchParams();
  const invitationId = search.get('invitation');
  const status = useSessionStore((s) => s.status);
  const flow = useSurveyAnswering({ surveyId, invitationId });
  const leaveDialog = useLeaveGuard(flow.dirty);
  const signedOut = status !== SessionStatus.SIGNED_IN;
  const toList = (
    <Link to="/surveys" className="button button--secondary">
      Về danh sách khảo sát
    </Link>
  );
  return (
    <section className="page survey-page" aria-labelledby="survey-title">
      <Link to="/surveys" className="page__back">
        <Icon name="chevron-left" />
        Khảo sát
      </Link>
      <h1 id="survey-title" className="page__title">
        {flow.survey?.name ?? 'Khảo sát'}
      </h1>
      {signedOut ? (
        <EmptyState
          icon="account-circle-outline"
          title="Đăng nhập để trả lời khảo sát"
          description="Khảo sát về đơn hàng đã giao được lưu trong tài khoản của bạn."
          action={
            <Link to={signInPath(surveyPath(surveyId, invitationId))} className="button button--primary">
              Đăng nhập
            </Link>
          }
        />
      ) : (
        <SurveyForm flow={flow} leave={toList} done={toList} />
      )}
      {leaveDialog}
    </section>
  );
}
