// Order notifications (Storefront SAD §4 J7; ADR-003 D7; E02-T12): turn Web Push on or off for this browser, and the
// buyer's opt-out for every device. Needs the buyer's session. The permission prompt appears only on the button.
import { PushChannelOffError, SessionStatus, usePushActions, usePushPreference, useSessionStore } from '@mnd-market/shared-logic';
import { LoadingState, PushSettings } from '@mnd-market/ui';
import { useEffect, useState } from 'react';
import { usePageTitle } from '../app/use-page-title.js';
import { currentSubscription, pushPermission, pushSupport, subscribeToPush, unsubscribeFromPush } from '../platform/web-push.js';
import { SignInRequired } from './order-states.jsx';

export function NotificationsPage() {
  usePageTitle('Thông báo đơn hàng');
  const status = useSessionStore((s) => s.status);
  return (
    <section className="page notifications-page" aria-labelledby="notifications-title">
      <h1 id="notifications-title" className="page__title">
        Thông báo đơn hàng
      </h1>
      {status === SessionStatus.SIGNED_IN ? <Settings /> : <SignInRequired returnTo="/notifications" />}
    </section>
  );
}


function Settings() {
  const support = pushSupport();
  const preference = usePushPreference();
  const actions = usePushActions();
  const [permission, setPermission] = useState(pushPermission());
  const [subscribed, setSubscribed] = useState(support === 'supported' ? null : false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    let live = true;
    if (support === 'supported') currentSubscription().then((s) => live && setSubscribed(Boolean(s)), () => live && setSubscribed(false));
    return () => {
      live = false;
    };
  }, [support]);

  if (subscribed === null || preference.isLoading) return <LoadingState />;

  const run = async (task, failure = 'failed') => {
    setBusy(true);
    setProblem(null);
    try {
      await task();
    } catch (error) {
      // The permission prompt answered "no" is not a failure: the page then shows the blocked note.
      setProblem(error instanceof PushChannelOffError ? 'channelOff' : error?.name === 'PermissionNotGrantedError' ? null : failure);
    } finally {
      setPermission(pushPermission());
      setBusy(false);
    }
  };
  const turnOn = () =>
    run(async () => {
      await actions.turnOn(subscribeToPush);
      setSubscribed(true);
      // Turning it on is a clear wish for notifications: lift an earlier opt-out too.
      if (preference.optedOut) await preference.setOptedOut(false);
    });
  const turnOff = () =>
    run(async () => {
      await actions.turnOff(await currentSubscription(), unsubscribeFromPush);
      setSubscribed(false);
    });

  return (
    <PushSettings
      support={support}
      permission={permission}
      subscribed={subscribed}
      optedOut={preference.optedOut}
      busy={busy || preference.isSaving}
      problem={problem ?? (preference.error ? 'preferenceFailed' : null)}
      onTurnOn={turnOn}
      onTurnOff={turnOff}
      onOptedOutChange={(optedOut) => run(() => preference.setOptedOut(optedOut), 'preferenceFailed')}
    />
  );
}
