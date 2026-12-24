import { useState } from 'react';
import { ChevronRight, Check } from 'lucide-react';
import { useSiteRef } from '@/contexts/SiteContext';
import { getApiErrorMessage } from '@/lib/api/errors';
import { menuImportsApi, type MenuImport, type MenuImportPreview } from '@/lib/api/imports';
import { notify } from '@/lib/toast';
import type { MenuCategory } from '@/lib/api/categories';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { CsvStepIndicator } from '@/components/csv-import/CsvStepIndicator';
import { CsvDropzone } from '@/components/csv-import/CsvDropzone';
import { categoryOptions } from '@/features/catalog/categories';

type Step = 'upload' | 'mapping' | 'preview';

const STEPS = [
  { id: 'upload' as const, label: 'Fichier' },
  { id: 'mapping' as const, label: 'Colonnes' },
  { id: 'preview' as const, label: 'Confirmer' },
];

const DAY_LABEL = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

interface DayImportCsvProps {
  open: boolean;
  targetDate: string;
  categories: MenuCategory[];
  onClose: () => void;
  onImported: () => void;
}

export function DayImportCsv({
  open,
  targetDate,
  categories,
  onClose,
  onImported,
}: DayImportCsvProps) {
  const site = useSiteRef();
  const [step, setStep] = useState<Step>('upload');
  const [uploadData, setUploadData] = useState<MenuImport | null>(null);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [previewData, setPreviewData] = useState<MenuImportPreview | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setStep('upload');
    setUploadData(null);
    setMapping({});
    setPreviewData(null);
    setError(null);
  };

  const handleUpload = async (file: File) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await menuImportsApi.create(site, file);
      setUploadData(data);
      setMapping(data.suggested_mapping);
      setStep('mapping');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erreur lors du chargement du fichier.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handlePreview = async () => {
    if (!uploadData) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await menuImportsApi.preview(site, uploadData.id, {
        column_mapping: mapping,
        start_date: targetDate,
      });
      setPreviewData(data);
      setStep('preview');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erreur lors de la prévisualisation.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!uploadData) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await menuImportsApi.confirm(site, uploadData.id, {
        column_mapping: mapping,
        start_date: targetDate,
      });
      const count = result.imported_count + result.replaced_count;
      notify.success(`${count} menu${count > 1 ? 's' : ''} importé${count > 1 ? 's' : ''}`);
      reset();
      onImported();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erreur lors de la confirmation.'));
    } finally {
      setIsLoading(false);
    }
  };

  const options = categoryOptions(categories);
  const replaced = previewData?.menus.filter((menu) => menu.has_duplicate).length ?? 0;
  const added = (previewData?.menus.length ?? 0) - replaced;

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          reset();
          onClose();
        }
      }}
    >
      <SheetContent side="right" className="flex w-full flex-col p-6 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Importer depuis un fichier CSV</SheetTitle>
        </SheetHeader>

        <CsvStepIndicator steps={STEPS} current={step} />

        <div className="flex-1 space-y-4 overflow-y-auto py-4">
          {step === 'upload' && (
            <CsvDropzone accept=".csv" hint="CSV, délimiteur auto-détecté" onFile={handleUpload} />
          )}

          {step === 'mapping' && uploadData && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Associez chaque colonne CSV à une catégorie du menu.
              </p>
              {uploadData.columns.map((col) => (
                <div key={col} className="flex items-center gap-2">
                  <span className="flex-1 truncate rounded-lg bg-muted px-2 py-1 font-mono text-xs">
                    {col}
                  </span>
                  <span className="text-xs text-muted-foreground">→</span>
                  <select
                    aria-label={`Catégorie de la colonne ${col}`}
                    value={mapping[col] ?? ''}
                    onChange={(e) => {
                      const next = { ...mapping };
                      if (e.target.value) next[col] = Number(e.target.value);
                      else delete next[col];
                      setMapping(next);
                    }}
                    className="flex-1 rounded-xl border border-border bg-background px-2 py-1.5 text-base focus:outline-none focus:ring-2 focus:ring-primary md:text-sm"
                  >
                    <option value="">Ignorer</option>
                    {options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          {step === 'preview' && previewData && (
            <div className="space-y-3">
              <div className="flex gap-2 text-xs">
                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                  {added} nouveau
                  {added > 1 ? 'x' : ''}
                </span>
                {replaced > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-400">
                    {replaced} remplacé
                    {replaced > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              {previewData.menus.map((m) => (
                <div key={m.date} className="space-y-1 rounded-xl border border-border bg-card p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold">
                      {DAY_LABEL.format(new Date(`${m.date}T12:00:00`))}
                    </p>
                    {m.has_duplicate && (
                      <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[0.625rem] text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                        Remplace
                      </span>
                    )}
                  </div>
                  <ul className="space-y-0.5">
                    {m.items.slice(0, 5).map((item, i) => (
                      <li key={i} className="text-xs text-foreground/70">
                        {item.name}
                      </li>
                    ))}
                    {m.items.length > 5 && (
                      <li className="text-xs text-muted-foreground">+{m.items.length - 5} plats</li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <SheetFooter className="gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              reset();
              onClose();
            }}
            disabled={isLoading}
          >
            Annuler
          </Button>
          {step === 'mapping' && (
            <Button onClick={handlePreview} disabled={isLoading} className="gap-1.5">
              {isLoading ? '…' : 'Prévisualiser'}
              <ChevronRight className="h-4 w-4" />
            </Button>
          )}
          {step === 'preview' && (
            <Button onClick={handleConfirm} disabled={isLoading} className="gap-1.5">
              <Check className="h-4 w-4" />
              {isLoading ? 'Import…' : "Confirmer l'import"}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
