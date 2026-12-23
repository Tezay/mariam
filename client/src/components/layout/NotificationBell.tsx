import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Bell, Info, AlertTriangle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { userApi, type Alert } from '@/lib/api/user';
import { cn } from '@/lib/utils';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { orgPath } from '@/lib/dashboard-routes';

const POLL_INTERVAL_MS = 15_000;

const LIVE_ALERT_STYLES: Record<Alert['severity'], string> = {
  error: 'border-l-2 border-red-500 bg-red-50 dark:bg-red-950/20',
  warning: 'border-l-2 border-amber-500 bg-amber-50 dark:bg-amber-950/20',
  info: 'border-l-2 border-blue-500 bg-blue-50 dark:bg-blue-950/20',
};

const LIVE_ALERT_ICON: Record<Alert['severity'], React.ReactNode> = {
  error: <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />,
  warning: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />,
  info: <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />,
};

function AlertText({ alert, isNew }: { alert: Alert; isNew: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="flex items-center gap-2 text-sm font-medium leading-snug text-foreground">
        {alert.title}
        {isNew && (
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-label="Nouveau" />
        )}
      </p>
      {alert.body && (
        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{alert.body}</p>
      )}
    </div>
  );
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const place = useOptionalPlace()?.place;
  const orgSites = place?.kind === 'org' ? orgPath(place.org, '/sites') : null;
  const [liveAlerts, setLiveAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(false);
  // New when the popover opened: the dots stay until it closes, the badge clears at once.
  const [shownAsNew, setShownAsNew] = useState<Set<string>>(new Set());
  const [searchParams, setSearchParams] = useSearchParams();
  const fromNotification = searchParams.get('alert');

  const fetchAlerts = useCallback(async () => {
    try {
      setLiveAlerts(await userApi.listAlerts());
    } catch {
      // A failed poll keeps what the bell already shows.
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const id = setInterval(fetchAlerts, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [fetchAlerts]);

  const markSeen = useCallback(async (keys: string[]) => {
    if (keys.length === 0) return;
    setLiveAlerts((alerts) =>
      alerts.map((alert) => (keys.includes(alert.key) ? { ...alert, new: false } : alert))
    );
    await userApi.markAlertsSeen(keys).catch(() => {});
  }, []);

  useEffect(() => {
    if (!fromNotification) return;
    void markSeen([fromNotification]);
    setSearchParams(
      (params) => {
        params.delete('alert');
        return params;
      },
      { replace: true }
    );
  }, [fromNotification, markSeen, setSearchParams]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    userApi
      .listAlerts()
      .then((alerts) => {
        setLiveAlerts(alerts);
        const fresh = alerts.filter((alert) => alert.new).map((alert) => alert.key);
        setShownAsNew(new Set(fresh));
        return markSeen(fresh);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, markSeen]);

  const unseen = liveAlerts.filter((alert) => alert.new).length;
  const count = unseen || liveAlerts.length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-9 w-9" aria-label="Notifications">
          <Bell className="h-4 w-4" />
          {count > 0 && (
            <span
              data-testid="bell-count"
              className={cn(
                'absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.625rem] font-bold leading-none ring-2 ring-card',
                unseen
                  ? 'bg-destructive text-destructive-foreground'
                  : 'bg-muted text-muted-foreground'
              )}
            >
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={8} className="w-[380px] p-0 shadow-lg">
        <div className="border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold">Notifications</h3>
        </div>

        <div className="max-h-[420px] overflow-y-auto">
          {loading && liveAlerts.length === 0 ? (
            <div className="flex h-24 items-center justify-center text-sm text-muted-foreground">
              Chargement…
            </div>
          ) : liveAlerts.length === 0 ? (
            <div className="flex h-24 flex-col items-center justify-center gap-2 text-muted-foreground">
              <Bell className="h-7 w-7 opacity-30" />
              <p className="text-sm">Aucune notification</p>
            </div>
          ) : (
            <ul>
              {liveAlerts.map((alert) => {
                // An alert spanning several sites is a supervisor's: it leads to the
                // list of their sites.
                const grouped = alert.sites.length > 1;
                return (
                  <li
                    key={alert.key}
                    className={cn('flex gap-3', LIVE_ALERT_STYLES[alert.severity])}
                  >
                    {grouped && orgSites ? (
                      <Link
                        to={orgSites}
                        onClick={() => setOpen(false)}
                        className="flex min-w-0 flex-1 gap-3 px-4 py-3 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
                      >
                        {LIVE_ALERT_ICON[alert.severity]}
                        <AlertText alert={alert} isNew={shownAsNew.has(alert.key)} />
                      </Link>
                    ) : (
                      <div className="flex min-w-0 flex-1 gap-3 px-4 py-3">
                        {LIVE_ALERT_ICON[alert.severity]}
                        <AlertText alert={alert} isNew={shownAsNew.has(alert.key)} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
