import { useState } from 'react';
import type { ServiceHours } from '@/lib/api/sites';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { sameHours, usualHours, type SiteForm } from './site-form';
import type { SettingsState } from './useSettingsState';

const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

// Kept in step with REMINDER_HOURS in server/app/services/menu_window.py (test_site_settings.py).
const REMINDER_HOURS = Array.from({ length: 9 }, (_, index) => index + 12);

type Hours = ServiceHours[string];

function sameEveryDay({ serviceDays, serviceHours }: SiteForm): boolean {
  const [first, ...others] = serviceDays.map((day) => serviceHours[String(day)]);
  return others.every((hours) => hours?.open === first?.open && hours?.close === first?.close);
}

/** `hours` is missing until some are entered: the fields then stay empty. */
function HoursFields({
  id,
  of,
  hours,
  onChange,
}: {
  id: string;
  of: string;
  hours?: Hours;
  onChange: (changes: Partial<Hours>) => void;
}) {
  return (
    <>
      <div>
        <Label htmlFor={`${id}-open`} className="mb-1 block text-xs text-muted-foreground">
          Ouverture
        </Label>
        <Input
          id={`${id}-open`}
          type="time"
          aria-label={`Ouverture, ${of}`}
          className="w-[6.5rem] sm:w-32"
          value={hours?.open ?? ''}
          onChange={(e) => onChange({ open: e.target.value })}
        />
      </div>
      <span className="mt-5 text-muted-foreground">→</span>
      <div>
        <Label htmlFor={`${id}-close`} className="mb-1 block text-xs text-muted-foreground">
          Fermeture
        </Label>
        <Input
          id={`${id}-close`}
          type="time"
          aria-label={`Fermeture, ${of}`}
          className="w-[6.5rem] sm:w-32"
          value={hours?.close ?? ''}
          onChange={(e) => onChange({ close: e.target.value })}
        />
      </div>
    </>
  );
}

export function HorairesTab({ state }: { state: SettingsState }) {
  const { form, update } = state;
  const { serviceDays, serviceHours } = form;
  const [shared, setShared] = useState(() => sameEveryDay(form));

  const setDays = (days: number[]) => {
    const usual = sameHours(days, usualHours(form));
    update({
      serviceDays: days,
      serviceHours: shared ? { ...serviceHours, ...usual } : { ...usual, ...serviceHours },
    });
  };

  const setSharedHours = (hours: Hours) =>
    update({ serviceHours: { ...serviceHours, ...sameHours(serviceDays, hours) } });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Jours et horaires de service</CardTitle>
          <CardDescription>
            Sélectionnez les jours d'ouverture et les horaires associés
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {DAY_NAMES.map((day, index) => {
              const served = serviceDays.includes(index);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={served}
                  onClick={() =>
                    setDays(
                      served
                        ? serviceDays.filter((d) => d !== index)
                        : [...serviceDays, index].sort()
                    )
                  }
                  className={`rounded-xl border-2 px-4 py-2 transition-all ${
                    served
                      ? 'border-primary bg-primary/10 font-medium text-primary'
                      : 'border-border text-muted-foreground hover:border-muted-foreground'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <p className="text-sm text-muted-foreground">
            {serviceDays.length} jour{serviceDays.length > 1 ? 's' : ''} de service par semaine
          </p>

          {serviceDays.length > 0 && (
            <div className="space-y-4 border-t border-border pt-2">
              <label className="flex cursor-pointer select-none items-center gap-2">
                <input
                  type="checkbox"
                  checked={shared}
                  onChange={(e) => {
                    setShared(e.target.checked);
                    if (e.target.checked) setSharedHours(usualHours(form));
                  }}
                  className="rounded"
                />
                <span className="text-sm font-medium">Mêmes horaires pour tous les jours</span>
              </label>

              {shared ? (
                <div className="flex items-center gap-2 sm:gap-4">
                  <HoursFields
                    id="hours-shared"
                    of="tous les jours"
                    hours={serviceHours[String(serviceDays[0])]}
                    onChange={(changes) => setSharedHours({ ...usualHours(form), ...changes })}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {serviceDays.map((day) => (
                    <div
                      key={day}
                      className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap sm:gap-4"
                    >
                      <span className="w-full text-sm font-medium sm:w-24">{DAY_NAMES[day]}</span>
                      <HoursFields
                        id={`hours-${day}`}
                        of={DAY_NAMES[day].toLowerCase()}
                        hours={serviceHours[String(day)]}
                        onChange={(changes) =>
                          update({
                            serviceHours: {
                              ...serviceHours,
                              [String(day)]: {
                                ...(serviceHours[String(day)] ?? usualHours(form)),
                                ...changes,
                              },
                            },
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rappel du menu de demain</CardTitle>
          <CardDescription>
            Si le menu de demain n'est pas publié à cette heure, l'équipe reçoit un rappel.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Label htmlFor="menu-reminder-hour" className="sr-only">
            Heure du rappel
          </Label>
          <select
            id="menu-reminder-hour"
            value={form.menuReminderHour}
            onChange={(e) => update({ menuReminderHour: Number(e.target.value) })}
            className="h-9 rounded-lg border border-border bg-background px-3 text-base focus:outline-none focus:ring-2 focus:ring-primary md:text-sm"
          >
            {REMINDER_HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {hour} h
              </option>
            ))}
          </select>
        </CardContent>
      </Card>
    </div>
  );
}
