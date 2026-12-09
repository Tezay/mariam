import { Link, isRouteErrorResponse } from 'react-router';
import { PublicErrorFallback } from '@/components/ErrorBoundary';
import { NotFoundIllustration } from '@/components/illustrations';

// A 404 also comes from a proxy in front while a deployment recreates the containers:
// an outage, not a missing page.
const PAGE = { title: 'Page introuvable', text: "L'adresse est peut-être incomplète ou ancienne." };
const MISSING: Record<string, { title: string; text: string }> = {
  organization: PAGE,
  site: {
    title: 'Restaurant introuvable',
    text: "Ce restaurant n'existe pas ou n'est plus en ligne.",
  },
  page: PAGE,
};

function wayBack(kind: string, org?: string, site?: string): [string, string] {
  if (kind === 'page' && org && site) return [`/${org}/${site}`, 'Voir le menu'];
  if (kind === 'site' && org) return [`/${org}`, 'Voir les restaurants'];
  return ['/', "Retour à l'accueil"];
}

export function PublicError({ error, org, site }: { error: unknown; org?: string; site?: string }) {
  const kind =
    isRouteErrorResponse(error) && error.status === 404 && typeof error.data === 'string'
      ? error.data
      : '';
  const missing = MISSING[kind];
  if (!missing) return <PublicErrorFallback error={error} />;
  const [back, label] = wayBack(kind, org, site);
  return (
    <main className="public-page flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <NotFoundIllustration className="w-44" />
      <h1 className="mt-4 text-xl font-semibold tracking-tight">{missing.title}</h1>
      <p className="mt-2 max-w-sm text-sm text-site-subtle">{missing.text}</p>
      <Link
        to={back}
        className="mt-6 inline-flex items-center rounded-xl bg-site-brand-solid px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
      >
        {label}
      </Link>
    </main>
  );
}
