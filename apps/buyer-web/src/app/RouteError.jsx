// Router error boundary: a render error or a page chunk that failed to load (for example after a deploy).
import { useRouteError } from 'react-router';
import { ErrorState } from '../components/states.jsx';

export function RouteError() {
  const error = useRouteError();
  return (
    <main className="app-main">
      <ErrorState error={error} onRetry={() => window.location.reload()} />
    </main>
  );
}
