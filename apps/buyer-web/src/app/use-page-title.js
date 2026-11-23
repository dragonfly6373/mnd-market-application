import { useEffect } from 'react';

export const APP_NAME = 'MND Market';

/** Sets the document title for the current page: "<title> · MND Market". */
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [title]);
}
