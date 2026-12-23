import type { ServiceHours } from '@/lib/api/sites';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { DAY_NAMES } from './settings-shared';
import type { SettingsState } from './useSettingsState';

// Kept in step with REMINDER_HOURS in server/app/services/menu_window.py (test_site_settings.py).
const REMINDER_HOURS = Array.from({ length: 9 }, (_, index) => index + 12);

export function HorairesTab({ state }: { state: SettingsState }) {
  const {
    serviceDays,
    setServiceDays,
    serviceHours,
    setServiceHours,
    sameHoursForAll,
    setSameHoursForAll,
    menuReminderHour,
    setMenuReminderHour,
  } = state;

  const toggleDay = (day: number) => {
    setServiceDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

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
            {DAY_NAMES.map((day, index) => (
              <button
                key={index}
                onClick={() => toggleDay(index)}
                className={`rounded-lg border-2 px-4 py-2 transition-all ${
                  serviceDays.includes(index)
                    ? 'border-primary bg-primary/10 font-medium text-primary'
                    : 'border-border text-muted-foreground hover:border-muted-foreground'
                }`}
              >
                {day}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            {serviceDays.length} jour{serviceDays.length > 1 ? 's' : ''} de service par semaine
          </p>

          {serviceDays.length > 0 && (
            <div className="space-y-4 border-t border-border pt-2">
              <label className="flex cursor-pointer select-none items-center gap-2">
                <input
                  type="checkbox"
                  checked={sameHoursForAll}
                  onChange={(e) => {
                    setSameHoursForAll(e.target.checked);
                    if (e.target.checked) {
                      const first = Object.values(serviceHours)[0] ?? {
                        open: '11:30',
                        close: '14:00',
                      };
                      const unified: ServiceHours = {};
                      serviceDays.forEach((d) => {
                        unified[String(d)] = { ...first };
                      });
                      setServiceHours(unified);
                    }
                  }}
                  className="rounded"
                />
                <span className="text-sm font-medium">Mêmes horaires pour tous les jours</span>
              </label>

              {sameHoursForAll ? (
                <div className="flex items-center gap-2 sm:gap-4">
                  <div>
                    <Label className="mb-1 block text-xs text-muted-foreground">Ouverture</Label>
                    <Input
                      type="time"
                      className="w-[6.5rem] sm:w-32"
                      value={Object.values(serviceHours)[0]?.open ?? '11:30'}
                      onChange={(e) => {
                        const val = e.target.value;
                        setServiceHours((prev) => {
                          const next: ServiceHours = {};
                          serviceDays.forEach((d) => {
                            next[String(d)] = {
                              open: val,
                              close: prev[String(d)]?.close ?? '14:00',
                            };
                          });
                          return next;
                        });
                      }}
                    />
                  </div>
                  <span className="mt-5 text-muted-foreground">→</span>
                  <div>
                    <Label className="mb-1 block text-xs text-muted-foreground">Fermeture</Label>
                    <Input
                      type="time"
                      className="w-[6.5rem] sm:w-32"
                      value={Object.values(serviceHours)[0]?.close ?? '14:00'}
                      onChange={(e) => {
                        const val = e.target.value;
                        setServiceHours((prev) => {
                          const next: ServiceHours = {};
                          serviceDays.forEach((d) => {
                            next[String(d)] = {
                              open: prev[String(d)]?.open ?? '11:30',
                              close: val,
                            };
                          });
                          return next;
                        });
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {[...serviceDays]
                    .sort((a, b) => a - b)
                    .map((d) => (
                      <div
                        key={d}
                        className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap sm:gap-4"
                      >
                        <span className="w-full text-sm font-medium sm:w-24">{DAY_NAMES[d]}</span>
                        <div>
                          <Label className="mb-1 block text-xs text-muted-foreground">
                            Ouverture
                          </Label>
                          <Input
                            type="time"
                            className="w-[6.5rem] sm:w-32"
                            value={serviceHours[String(d)]?.open ?? '11:30'}
                            onChange={(e) =>
                              setServiceHours((prev) => ({
                                ...prev,
                                [String(d)]: {
                                  open: e.target.value,
                                  close: prev[String(d)]?.close ?? '14:00',
                                },
                              }))
                            }
                          />
                        </div>
                        <span className="mt-5 text-muted-foreground">→</span>
                        <div>
                          <Label className="mb-1 block text-xs text-muted-foreground">
                            Fermeture
                          </Label>
                          <Input
                            type="time"
                            className="w-[6.5rem] sm:w-32"
                            value={serviceHours[String(d)]?.close ?? '14:00'}
                            onChange={(e) =>
                              setServiceHours((prev) => ({
                                ...prev,
                                [String(d)]: {
                                  open: prev[String(d)]?.open ?? '11:30',
                                  close: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>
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
            value={menuReminderHour}
            onChange={(e) => setMenuReminderHour(Number(e.target.value))}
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
