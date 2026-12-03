// The buyer's inbox (Storefront SAD §4 J7; ADR-025 D7; backend ADR-085): the persisted notifications, newest first, with
// "Xem thêm", read marks, and the promotions opt-in (off by default). It is the Mini App's only channel (no Web Push
// there). Needs the buyer's session.
import { SessionStatus, useInbox, useInboxActions, usePromotionsOptIn, useSessionStore } from '@mnd-market/shared-logic';
import { InboxList, PromotionsOptIn } from '@mnd-market/ui';
import { Link } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { SignInRequired, needsSignIn } from './order-states.jsx';

export function InboxPage() {
  usePageTitle('Hộp thư');
  const status = useSessionStore((s) => s.status);
  return (
    <section className="page inbox-page" aria-labelledby="inbox-title">
      <h1 id="inbox-title" className="page__title">
        Hộp thư
      </h1>
      {status === SessionStatus.SIGNED_IN ? <Inbox /> : <SignInRequired returnTo="/inbox" />}
    </section>
  );
}

function Inbox() {
  const inbox = useInbox();
  const actions = useInboxActions();
  const promotions = usePromotionsOptIn();
  // Following a message marks it read; the follow-up read refreshes the list and the count.
  const renderItemLink = (item, content, className) => (
    <Link to={item.path} className={className} onClick={() => !item.read && actions.markRead(item.id).catch(() => {})}>
      {content}
    </Link>
  );
  if (needsSignIn(inbox.error)) return <SignInRequired returnTo="/inbox" />;
  return (
    <>
      <InboxList
        {...inbox}
        renderItemLink={renderItemLink}
        onMarkRead={(item) => actions.markRead(item.id).catch(() => {})}
        onMarkAllRead={() => actions.markAllRead().catch(() => {})}
        isMarkingAll={actions.isMarkingAll}
        actionError={actions.error}
      />
      <PromotionsOptIn optedIn={promotions.optedIn} disabled={promotions.isLoading || promotions.isSaving} error={promotions.error} onChange={(next) => promotions.setOptedIn(next).catch(() => {})} />
    </>
  );
}
