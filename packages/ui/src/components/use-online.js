import { useSyncExternalStore } from 'react';

const subscribe = (notify) => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};

/** Whether the browser (or the Mini App webview) believes it has a network. A hint only: a request can still fail. */
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
