// Router error boundary: a render error or a page chunk that failed to load.
import { ErrorState } from '@mnd-market/ui';
import { useRouteError } from 'react-router';

export function RouteError() {
  const error = useRouteError();
  return (
    <main className="app-main">
      <ErrorState error={error} onRetry={() => window.location.reload()} />
    </main>
  );
}
