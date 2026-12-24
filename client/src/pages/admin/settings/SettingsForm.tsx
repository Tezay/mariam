import type { ReactNode } from 'react';
import { useOutletContext } from 'react-router';
import { InlineError } from '@/components/InlineError';
import { Page } from '@/components/layout/Page';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorType } from '@/lib/api/errors';
import { isLoaded, type SettingsContext, type SettingsState } from './useSettingsState';

/** A section written by the save bar of `SettingsLayout`, which holds the state they share. */
export function SettingsForm({
  description,
  action,
  children,
}: {
  description: ReactNode;
  action?: ReactNode;
  children: (state: SettingsState) => ReactNode;
}) {
  const state = useOutletContext<SettingsContext>();

  if (state.loadError) {
    return <InlineError type={getErrorType(state.loadError)} onRetry={state.reload} />;
  }
  return (
    <Page width="reading" description={description} action={action}>
      {isLoaded(state) ? (
        children(state)
      ) : (
        <>
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </>
      )}
    </Page>
  );
}
