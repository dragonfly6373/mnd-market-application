// The buyer's pending surveys (Storefront SAD §4 J10, ADR-016 D2, D3, D8; E04-T02). Needs the buyer's session.
import { SessionStatus, signInPath, usePendingSurveyList, useSessionStore } from '@mnd-market/shared-logic';
import { EmptyState, SurveyList } from '@mnd-market/ui';
import { Link } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { needsSignIn, HomeLink } from './order-states.jsx';

/** The answering page of one survey; the invitation ID is the only thing in the query string (ADR-016 D13). */
export const surveyPath = (surveyId, invitationId) => `/surveys/${encodeURIComponent(surveyId)}${invitationId ? `?invitation=${encodeURIComponent(invitationId)}` : ''}`;

const renderAnswerLink = (item, label) => (
  <Link to={surveyPath(item.surveyId, item.invitationId)} className="button button--primary">
    {label}
  </Link>
);

export function SurveysPage() {
  usePageTitle('Khảo sát');
  const status = useSessionStore((s) => s.status);
  const list = usePendingSurveyList();
  const signedOut = status !== SessionStatus.SIGNED_IN || needsSignIn(list.error);
  return (
    <section className="page surveys-page" aria-labelledby="surveys-title">
      <h1 id="surveys-title" className="page__title">
        Khảo sát
      </h1>
      {signedOut ? (
        <EmptyState
          icon="account-circle-outline"
          title="Đăng nhập để xem khảo sát"
          description="Khảo sát về đơn hàng đã giao được lưu trong tài khoản của bạn."
          action={
            <Link to={signInPath('/surveys')} className="button button--primary">
              Đăng nhập
            </Link>
          }
        />
      ) : (
        <SurveyList {...list} renderAnswerLink={renderAnswerLink} emptyAction={<HomeLink />} />
      )}
    </section>
  );
}
