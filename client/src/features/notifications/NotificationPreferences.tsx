import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import type { NotifPreferences } from '@/lib/api/user';
import { Switch } from '@/components/ui/switch';

/** What a row shows while its change travels to the server, and just after. */
export type SaveState = { key: keyof NotifPreferences; state: 'saving' | 'saved' } | null;

interface Rule {
  key: keyof NotifPreferences;
  label: string;
  hint?: string;
  only?: 'site' | 'org';
}

const DIGEST_DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const DIGEST_HOURS = Array.from({ length: 16 }, (_, index) => index + 6);

// Kept in step with RULES in server/app/services/alerts.py.
const GROUPS: { title: string; rules: Rule[] }[] = [
  {
    title: 'Menu',
    rules: [
      {
        key: 'notify_menu_unpublished',
        label: 'Menu du jour non publié',
        hint: 'Uniquement les jours où le service est ouvert.',
        only: 'site',
      },
      {
        key: 'notify_menu_during_service',
        label: 'Alerte urgente pendant le service',
        hint: "Signale en rouge si le service a commencé et le menu n'est pas visible.",
      },
      {
        key: 'notify_menu_tomorrow',
        label: 'Menu de demain non préparé',
        hint: "À partir de l'heure choisie dans les réglages du restaurant.",
        only: 'site',
      },
    ],
  },
  {
    title: 'Activité',
    rules: [
      {
        key: 'notify_traffic_drop',
        label: 'Chute de fréquentation',
        hint: 'Consultations de la veille très en dessous des mêmes jours précédents.',
      },
      {
        key: 'notify_low_satisfaction',
        label: 'Satisfaction en baisse',
        hint: 'Score de la semaine sous le seuil, à partir de 30 avis.',
      },
      {
        key: 'notify_vote_anomaly',
        label: 'Votes suspects',
        hint: 'Plus de votes que de visiteurs uniques sur une journée.',
      },
      {
        key: 'notify_site_inactive',
        label: 'Site sans activité',
        hint: 'Aucune action enregistrée depuis une semaine.',
        only: 'org',
      },
    ],
  },
];

function Saved({ state }: { state: 'saving' | 'saved' }) {
  return state === 'saving' ? (
    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
  ) : (
    <Check
      className="h-3.5 w-3.5 shrink-0"
      style={{ color: 'hsl(var(--color-success))' }}
      aria-label="Enregistré"
    />
  );
}

function Row({
  label,
  hint,
  checked,
  onChange,
  status,
  disabled = false,
  children,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  status?: 'saving' | 'saved';
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-medium text-foreground">
          {label}
          {status && <Saved state={status} />}
        </p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} />
    </div>
  );
}

const DAYS_BEFORE_MAX = 30;

/** Saved on leaving the field: a number half typed is not a choice. */
function DaysBefore({ value, onChange }: { value: number; onChange: (days: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const commit = () => {
    const typed = Math.round(Number(text));
    const days = typed >= 1 ? Math.min(DAYS_BEFORE_MAX, typed) : value;
    setText(String(days));
    if (days !== value) onChange(days);
  };

  return (
    <input
      type="number"
      min={1}
      max={DAYS_BEFORE_MAX}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === 'Enter' && commit()}
      aria-label="Jours avant le jour férié"
      className="w-16 rounded-lg border border-border bg-background px-2 py-1 text-center text-base focus:outline-none focus:ring-2 focus:ring-primary md:text-sm"
    />
  );
}

const GROUP_TITLE = 'text-xs font-semibold uppercase tracking-wider text-muted-foreground';

interface PreferencesProps {
  prefs: NotifPreferences;
  onChange: (patch: Partial<NotifPreferences>) => void;
  saveState: SaveState;
}

function statusReader(saveState: SaveState) {
  return (key: keyof NotifPreferences) => (saveState?.key === key ? saveState.state : undefined);
}

/** Which of the bell's alerts also go out as notifications: the bell itself shows them all. */
export function PushPreferences({
  prefs,
  onChange,
  scopes,
  saveState,
  pushOn,
}: PreferencesProps & {
  /** The rules shown: a site team's, a supervisor's, or both for an account that is both. */
  scopes: ('site' | 'org')[];
  /** Whether a browser of the account receives notifications; the switches wait for one. */
  pushOn: boolean;
}) {
  const statusOf = statusReader(saveState);
  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">
        {pushOn
          ? "Toutes les alertes s'affichent dans la cloche. Choisissez celles qui arrivent aussi en notification sur vos appareils."
          : "Toutes les alertes s'affichent dans la cloche. Activez les notifications sur un appareil pour en recevoir aussi en dehors de Mariam."}
      </p>
      {GROUPS.map((group) => {
        const rules = group.rules.filter((rule) => !rule.only || scopes.includes(rule.only));
        return (
          <div key={group.title} className="space-y-4">
            <p className={GROUP_TITLE}>{group.title}</p>
            {rules.map((rule) => (
              <Row
                key={rule.key}
                label={rule.label}
                hint={rule.hint}
                checked={pushOn && Boolean(prefs[rule.key])}
                disabled={!pushOn}
                status={statusOf(rule.key)}
                onChange={(value) => onChange({ [rule.key]: value })}
              />
            ))}
          </div>
        );
      })}

      {scopes.includes('site') && (
        <div className="space-y-4">
          <p className={GROUP_TITLE}>Jours fériés</p>
          <Row
            label="Un jour férié approche"
            hint="Dans la cloche à partir du nombre de jours choisi."
            checked={pushOn && prefs.notify_holiday_approaching}
            disabled={!pushOn}
            status={statusOf('notify_holiday_approaching') ?? statusOf('holiday_alert_days_before')}
            onChange={(value) => onChange({ notify_holiday_approaching: value })}
          >
            <div className="flex shrink-0 items-center gap-2">
              <DaysBefore
                value={prefs.holiday_alert_days_before}
                onChange={(days) => onChange({ holiday_alert_days_before: days })}
              />
              <span className="whitespace-nowrap text-xs text-muted-foreground">jours avant</span>
            </div>
          </Row>
        </div>
      )}
    </div>
  );
}

export function DigestPreferences({ prefs, onChange, saveState }: PreferencesProps) {
  const statusOf = statusReader(saveState);
  return (
    <div className="space-y-4">
      <Row
        label="Résumé hebdomadaire par email"
        hint="Publication, fréquentation, satisfaction, plats de la semaine et alertes ouvertes."
        checked={prefs.weekly_digest}
        status={statusOf('weekly_digest') ?? statusOf('digest_day') ?? statusOf('digest_hour')}
        onChange={(value) => onChange({ weekly_digest: value })}
      />
      {prefs.weekly_digest && (
        <div className="ml-7 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Envoi le</span>
          <select
            value={prefs.digest_day}
            onChange={(event) => onChange({ digest_day: Number(event.target.value) })}
            aria-label="Jour d'envoi"
            className="h-9 rounded-lg border border-border bg-background px-2 text-base md:text-sm"
          >
            {DIGEST_DAYS.map((day, index) => (
              <option key={day} value={index}>
                {day}
              </option>
            ))}
          </select>
          <span className="text-muted-foreground">à</span>
          <select
            value={prefs.digest_hour}
            onChange={(event) => onChange({ digest_hour: Number(event.target.value) })}
            aria-label="Heure d'envoi"
            className="h-9 rounded-lg border border-border bg-background px-2 text-base md:text-sm"
          >
            {DIGEST_HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {String(hour).padStart(2, '0')}:00
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">
            heure de Paris. Le résumé porte toujours sur la dernière semaine complète, du lundi au
            dimanche.
          </span>
        </div>
      )}
    </div>
  );
}
