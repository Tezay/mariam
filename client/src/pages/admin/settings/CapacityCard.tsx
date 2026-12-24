import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Gauge } from 'lucide-react';
import { CapacityGauge } from '@/components/CapacityGauge';
import { SERVICE_CAPACITY_MAX } from '@/lib/site-profile';
import type { SettingsState } from './useSettingsState';

// A winter instant, so the example reads 12h05 all year.
const EXAMPLE_REACHED_AT = '2026-01-15T11:05:00Z';

export function CapacityCard({ state }: { state: SettingsState }) {
  const { serviceCapacity } = state.form;
  const meals = Number(serviceCapacity);

  return (
    <Card id="capacity" className="scroll-mt-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Gauge className="h-5 w-5 text-muted-foreground" />
          Capacité maximale
        </CardTitle>
        <CardDescription>
          Le nombre de repas que l'équipe peut servir à chaque service. Votre page publique
          l'affiche, et l'équipe y indique depuis « Service » quand il est atteint.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <Label htmlFor="service-capacity">Repas par service</Label>
          <Input
            id="service-capacity"
            type="number"
            inputMode="numeric"
            min={1}
            max={SERVICE_CAPACITY_MAX}
            value={serviceCapacity}
            aria-describedby="service-capacity-help"
            onChange={(e) => state.update({ serviceCapacity: e.target.value })}
            onBlur={(e) => {
              const raw = Math.round(Number(e.target.value));
              state.update({
                serviceCapacity:
                  !e.target.value || Number.isNaN(raw)
                    ? ''
                    : String(Math.min(SERVICE_CAPACITY_MAX, Math.max(1, raw))),
              });
            }}
            className="w-32"
          />
          <p id="service-capacity-help" className="text-xs text-muted-foreground">
            Laissez vide pour ne pas l'afficher.
          </p>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Aperçu sur votre page
          </p>
          {meals > 0 ? (
            <div className="space-y-2 rounded-2xl bg-site-page p-3 text-site-text">
              <CapacityGauge capacity={meals} state="available" reachedAt={null} />
              <CapacityGauge capacity={meals} state="reached" reachedAt={EXAMPLE_REACHED_AT} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Saisissez un nombre de repas pour voir la vignette.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
