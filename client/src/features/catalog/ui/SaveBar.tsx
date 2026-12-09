import { Button } from '@/components/ui/button';
import { plural } from '@/features/analytics/format';
import { ActionBar } from '@/components/layout/ActionBar';

export function SaveBar({
  changes,
  saving,
  disabled,
  onSave,
  onCancel,
}: {
  changes: number;
  saving: boolean;
  disabled?: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  if (changes === 0) return null;
  return (
    <ActionBar className="mt-6 rounded-xl border border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">
          {changes} {plural(changes, 'modification')} non {plural(changes, 'enregistrée')}
        </span>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Annuler
          </Button>
          <Button onClick={onSave} disabled={saving || disabled}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </div>
      </div>
    </ActionBar>
  );
}
