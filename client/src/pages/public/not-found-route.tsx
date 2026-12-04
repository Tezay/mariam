import { data } from 'react-router';
import { PublicError } from './PublicError';
import type { Route } from './+types/not-found-route';

export function loader(): never {
  throw data('page', { status: 404 });
}

// A route with no component would answer as a resource, without the page.
export default function NotFoundRoute() {
  return null;
}

export function ErrorBoundary({ error, params }: Route.ErrorBoundaryProps) {
  return <PublicError error={error} org={params.org} site={params.site} />;
}
