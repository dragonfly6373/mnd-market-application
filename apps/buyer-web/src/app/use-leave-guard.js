// Asks before the buyer leaves a form with typed answers (ADR-016 D9): in-app navigation through the router's
// blocker, closing the tab through `beforeunload`. Nothing about the answers is read here.
import { useConfirm } from '@mnd-market/ui';
import { useEffect } from 'react';
import { useBlocker } from 'react-router';

/** Returns the dialog element to render. `dirty` is true while there is something to lose. */
export function useLeaveGuard(dirty) {
  const [confirm, dialog] = useConfirm();
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm({ title: 'Rời khỏi khảo sát?', description: 'Câu trả lời bạn đã nhập sẽ không được lưu.', confirmLabel: 'Rời đi', cancelLabel: 'Ở lại', destructive: true }).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return dialog;
}
