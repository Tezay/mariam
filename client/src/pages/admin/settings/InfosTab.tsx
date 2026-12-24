import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FORMULAS } from '@/lib/site-profile';
import { cn } from '@/lib/utils';
import { AddressField } from './AddressField';
import type { CheckedField } from './site-form';
import type { SettingsState } from './useSettingsState';

function CheckedInput({
  state,
  field,
  label,
  help,
  type = 'text',
  placeholder,
}: {
  state: SettingsState;
  field: CheckedField;
  label: string;
  help?: string;
  type?: string;
  placeholder: string;
}) {
  const problem = state.errors[field];
  const note = problem ?? help;
  return (
    <div>
      <Label htmlFor={field}>{label}</Label>
      <Input
        id={field}
        type={type}
        value={state.form[field]}
        onChange={(e) => state.update({ [field]: e.target.value })}
        onBlur={() => state.checkField(field)}
        placeholder={placeholder}
        aria-invalid={problem ? true : undefined}
        aria-describedby={note ? `${field}-note` : undefined}
        className={cn(problem && 'border-destructive focus-visible:ring-destructive')}
      />
      {note && (
        <p
          id={`${field}-note`}
          className={cn('mt-1 text-xs', problem ? 'text-destructive' : 'text-muted-foreground')}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export function InfosTab({ state }: { state: SettingsState }) {
  const { form, update } = state;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Informations générales</CardTitle>
        <CardDescription>Nom et coordonnées du restaurant</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <CheckedInput
          state={state}
          field="name"
          label="Nom du restaurant"
          help="Il s'affiche sur le menu public et dans les invitations envoyées par e-mail."
          placeholder="Restaurant Universitaire"
        />

        <fieldset>
          <legend className="text-sm font-medium">Formules</legend>
          <p className="mb-3 mt-1 text-xs text-muted-foreground">
            Cochez ce que le restaurant propose : les étudiants peuvent filtrer leur recherche par
            formule.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FORMULAS.map(({ id, label, icon: Icon }) => (
              <label
                key={id}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-2 text-sm transition-colors hover:bg-muted"
              >
                <input
                  type="checkbox"
                  checked={form.formulas.includes(id)}
                  onChange={(e) =>
                    update({
                      formulas: e.target.checked
                        ? [...form.formulas, id]
                        : form.formulas.filter((formula) => formula !== id),
                    })
                  }
                  className="rounded"
                />
                <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <AddressField state={state} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CheckedInput
            state={state}
            field="email"
            label="Adresse e-mail"
            type="email"
            placeholder="contact@ru.fr"
          />
          <CheckedInput
            state={state}
            field="phone"
            label="Téléphone"
            type="tel"
            placeholder="+33 1 23 45 67 89"
          />
        </div>
      </CardContent>
    </Card>
  );
}
