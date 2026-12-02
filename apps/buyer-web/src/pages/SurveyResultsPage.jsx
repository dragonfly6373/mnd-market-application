// The results the backend shares with a respondent of one survey (Storefront SAD §4 J10, ADR-016 D10; E04-T04).
// Aggregates only. Needs the buyer's session.
import { SessionStatus, signInPath, useSessionStore, useSurveyResultsView } from '@mnd-market/shared-logic';
import { EmptyState, Icon, SurveyResults } from '@mnd-market/ui';
import { Link, useParams } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';

export function SurveyResultsPage() {
  usePageTitle('Kết quả khảo sát');
  const { surveyId } = useParams();
  const status = useSessionStore((s) => s.status);
  const view = useSurveyResultsView(surveyId);
  const path = `/surveys/${encodeURIComponent(surveyId)}/results`;
  return (
    <section className="page survey-page" aria-labelledby="survey-results-title">
      <Link to="/surveys" className="page__back">
        <Icon name="chevron-left" />
        Khảo sát
      </Link>
      <h1 id="survey-results-title" className="page__title">
        Kết quả khảo sát
      </h1>
      {status !== SessionStatus.SIGNED_IN ? (
        <EmptyState
          icon="account-circle-outline"
          title="Đăng nhập để xem kết quả"
          description="Kết quả chỉ dành cho người đã trả lời khảo sát."
          action={
            <Link to={signInPath(path)} className="button button--primary">
              Đăng nhập
            </Link>
          }
        />
      ) : (
        <SurveyResults view={view} />
      )}
    </section>
  );
}
