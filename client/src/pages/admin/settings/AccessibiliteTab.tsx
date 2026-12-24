import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Accessibility, CreditCard } from 'lucide-react';
import { PAYMENT_OPTIONS } from '@/lib/site-profile';
import type { SettingsState } from './useSettingsState';

export function AccessibiliteTab({ state }: { state: SettingsState }) {
  const { form, update } = state;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Accessibilité & paiements</CardTitle>
        <CardDescription>
          Informations pratiques affichées dans la fiche du restaurant
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <Label className="mb-3 flex items-center gap-1.5">
            <Accessibility className="h-4 w-4" />
            Accessibilité PMR
          </Label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {([null, true, false] as const).map((val) => (
              <label key={String(val)} className="flex cursor-pointer items-center gap-1.5 text-sm">
                <input
                  type="radio"
                  name="pmr_access"
                  checked={form.wheelchairAccess === val}
                  onChange={() => update({ wheelchairAccess: val })}
                />
                {val === null ? 'Non renseigné' : val ? 'Accessible' : 'Non accessible'}
              </label>
            ))}
          </div>
        </div>

        <div>
          <Label className="mb-3 flex items-center gap-1.5">
            <CreditCard className="h-4 w-4" />
            Méthodes de paiement acceptées
          </Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PAYMENT_OPTIONS.map((opt) => (
              <label
                key={opt.id}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-2 text-sm transition-colors hover:bg-muted"
              >
                <input
                  type="checkbox"
                  checked={form.paymentMethods.includes(opt.id)}
                  onChange={(e) =>
                    update({
                      paymentMethods: e.target.checked
                        ? [...form.paymentMethods, opt.id]
                        : form.paymentMethods.filter((method) => method !== opt.id),
                    })
                  }
                  className="rounded"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
