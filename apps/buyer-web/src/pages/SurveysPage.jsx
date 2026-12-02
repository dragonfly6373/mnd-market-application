// The buyer's pending surveys (Storefront SAD §4 J10, ADR-016 D2, D3, D8; E04-T02). Needs the buyer's session.
import { SessionStatus, signInPath, surveyPath, useAnsweredHistory, useOwnResponse, usePendingSurveyList, useReceiptLookup, useSessionStore } from '@mnd-market/shared-logic';
import { AnsweredSurveys, EmptyState, OwnAnswers, ReceiptLookup, SurveyList } from '@mnd-market/ui';
import { Link } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { needsSignIn, HomeLink } from './order-states.jsx';


const renderAnswerLink = (item, label) => (
  <Link to={surveyPath(item.surveyId, item.invitationId)} className="button button--primary">
    {label}
  </Link>
);

const renderResultsLink = (item, label) => (
  <Link to={`/surveys/${encodeURIComponent(item.surveyId)}/results`} className="button button--secondary">
    {label}
  </Link>
);

/** One answered survey's own answers (PROVISIONAL read by account, R28); a component, because it holds a hook. */
function OwnAnswersOf({ item }) {
  return <OwnAnswers own={useOwnResponse(item.surveyId)} name={item.name} />;
}

export function SurveysPage() {
  usePageTitle('Khảo sát');
  const status = useSessionStore((s) => s.status);
  const list = usePendingSurveyList();
  const history = useAnsweredHistory();
  const lookup = useReceiptLookup();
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
        <>
          <SurveyList {...list} renderAnswerLink={renderAnswerLink} emptyAction={<HomeLink />} />
          <h2 className="survey-order-card__title">Đã trả lời</h2>
          <AnsweredSurveys history={history} renderResultsLink={renderResultsLink} renderOwn={(item) => <OwnAnswersOf item={item} />} />
          <ReceiptLookup lookup={lookup} />
        </>
      )}
    </section>
  );
}
