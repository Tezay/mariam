/**
 * Generic error boundary. Catches render/lifecycle errors in its subtree and
 * shows a fallback instead of a white screen; the fallback reports the error.
 */
import { Component, useEffect, useState, type ReactNode } from 'react';
import { isRouteErrorResponse } from 'react-router';
import * as Sentry from '@sentry/react';
import { Mail, RefreshCw } from 'lucide-react';
import { ErrorIllustration } from '@/components/illustrations';
import { PageLoader } from '@/components/PageLoader';
import { Button } from '@/components/ui/button';
import { SUPPORT_EMAIL } from '@/lib/runtime-config';
import { canRecover, recover } from '@/lib/stale-build';

interface Props {
  children: ReactNode;
  fallback: (error: unknown) => ReactNode;
}

interface State {
  failed: boolean;
  error: unknown;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { failed: true, error };
  }

  render() {
    return this.state.failed ? this.props.fallback(this.state.error) : this.props.children;
  }
}

function reload() {
  window.location.reload();
}

/** A module that failed to load is mended by a reload: the loader shows meanwhile. */
function useRecovery(error: unknown): boolean {
  const [recovering] = useState(() => canRecover(error));
  useEffect(() => {
    if (recovering) void recover();
  }, [recovering]);
  return recovering;
}

/**
 * The Sentry event of the error, when Sentry is set up, for the support to find it. An
 * HTTP response a loader threw (the API down during a deployment) is expected, not a bug.
 */
function useReport(error: unknown, skip: boolean): string | null {
  const [reference, setReference] = useState<string | null>(null);
  useEffect(() => {
    if (skip || isRouteErrorResponse(error)) return;
    const eventId = Sentry.captureException(error);
    if (Sentry.getClient()) setReference(eventId);
  }, [error, skip]);
  return reference;
}

function supportLink(reference: string | null): string {
  const body = reference ? `\n\nRéférence de l'erreur : ${reference}` : '';
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Erreur sur Mariam')}&body=${encodeURIComponent(body)}`;
}

/** Theme-aware fallback for the whole app (admin may be in dark mode). */
export function AppErrorFallback({ error }: { error: unknown }) {
  const recovering = useRecovery(error);
  const reference = useReport(error, recovering);
  if (recovering) return <PageLoader />;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center text-foreground">
      <ErrorIllustration className="w-44" />
      <h1 className="mt-4 text-xl font-semibold tracking-tight">Une erreur est survenue</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        La page n'a pas pu s'afficher. Rechargez-la&nbsp;;{' '}
        {SUPPORT_EMAIL
          ? 'si le problème continue, écrivez au support.'
          : 'si le problème continue, réessayez plus tard.'}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button onClick={reload}>
          <RefreshCw className="h-4 w-4" />
          Recharger
        </Button>
        {SUPPORT_EMAIL && (
          <Button variant="outline" asChild>
            <a href={supportLink(reference)}>
              <Mail className="h-4 w-4" />
              Écrire au support
            </a>
          </Button>
        )}
      </div>
      {reference && (
        <p className="mt-8 text-xs text-muted-foreground">Référence de l'erreur : {reference}</p>
      )}
    </div>
  );
}

const PUBLIC_RETRY_SECONDS = 60;

export function PublicErrorFallback({ error }: { error: unknown }) {
  const recovering = useRecovery(error);
  useReport(error, recovering);
  useEffect(() => {
    if (recovering) return;
    const timer = setTimeout(reload, PUBLIC_RETRY_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [recovering]);
  if (recovering) return <PageLoader className="bg-site-page" />;

  // A TV display has no one to press the button; the tag also serves a page with no script.
  return (
    <div className="public-page flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <meta httpEquiv="refresh" content={String(PUBLIC_RETRY_SECONDS)} />
      <h1 className="text-xl font-semibold tracking-tight">Menu momentanément indisponible</h1>
      <p className="max-w-sm text-sm text-site-subtle">
        Nous n'avons pas pu afficher le menu. Merci de réessayer dans un instant.
      </p>
      <button
        onClick={reload}
        className="inline-flex items-center gap-2 rounded-xl bg-site-brand-solid px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
      >
        <RefreshCw className="h-4 w-4" />
        Réessayer
      </button>
    </div>
  );
}
