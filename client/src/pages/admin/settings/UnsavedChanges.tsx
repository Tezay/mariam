import { Save } from 'lucide-react';
import { ActionBar } from '@/components/layout/ActionBar';
import { Button } from '@/components/ui/button';
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard';
import { cn } from '@/lib/utils';

// Sticky, not fixed: at the end of the page the bar takes its own place after
// the last field instead of covering it.
export function UnsavedChanges({
  hasChanges,
  isSaving,
  onSave,
  keptUnder,
  className,
}: {
  hasChanges: boolean;
  isSaving: boolean;
  onSave: () => void;
  keptUnder: string;
  className?: string;
}) {
  const { dialog } = useUnsavedGuard(hasChanges, { keptUnder });

  return (
    <>
      {hasChanges && (
        <ActionBar className={cn('mt-8', className)}>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 shadow-lg animate-in fade-in slide-in-from-bottom-2">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
              <span className="hidden sm:inline">Modifications non enregistrées</span>
              <span className="sm:hidden">Non enregistré</span>
            </p>
            <Button onClick={onSave} disabled={isSaving} size="sm" className="gap-2">
              <Save className="h-3.5 w-3.5" />
              {isSaving ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </div>
        </ActionBar>
      )}
      {dialog}
    </>
  );
}
