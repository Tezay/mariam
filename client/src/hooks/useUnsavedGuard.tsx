import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useBlocker } from 'react-router';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/**
 * Asks before unsaved changes are lost: on the way to another page, when the tab
 * closes, or before what goes through `guarded`. The caller renders `dialog`.
 * Pages below `keptUnder` share the changes: moving between them loses nothing.
 */
export function useUnsavedGuard(
  hasChanges: boolean,
  { keptUnder }: { keptUnder?: string } = {}
): {
  guarded: (action: () => void) => void;
  dialog: ReactNode;
} {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasChanges &&
      currentLocation.pathname !== nextLocation.pathname &&
      !(keptUnder && nextLocation.pathname.startsWith(`${keptUnder}/`))
  );
  const [pending, setPending] = useState<{ action: () => void } | null>(null);

  useEffect(() => {
    if (!hasChanges) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasChanges]);

  const guarded = useCallback(
    (action: () => void) => {
      if (hasChanges) setPending({ action });
      else action();
    },
    [hasChanges]
  );

  const stay = () => {
    setPending(null);
    blocker.reset?.();
  };
  const leave = () => {
    pending?.action();
    setPending(null);
    blocker.proceed?.();
  };

  const dialog = (
    <AlertDialog
      open={pending !== null || blocker.state === 'blocked'}
      onOpenChange={(open) => {
        if (!open) stay();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Modifications non enregistrées</AlertDialogTitle>
          <AlertDialogDescription>Si vous continuez, elles seront perdues.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Rester</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              // The dialog's own closing means « stay », and would cancel the departure.
              e.preventDefault();
              leave();
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Continuer sans enregistrer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { guarded, dialog };
}
