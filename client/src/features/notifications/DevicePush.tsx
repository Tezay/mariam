import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BellRing, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import {
  disableThisDevice,
  enableFailure,
  enableThisDevice,
  thisDeviceId,
} from '@/lib/account-push';
import { detectPlatform, isPwaInstalled } from '@/lib/app-install';
import { getApiErrorMessage } from '@/lib/api/errors';
import { userApi, type PushDevice } from '@/lib/api/user';
import { installPath } from '@/lib/dashboard-routes';
import { isPushSupported } from '@/lib/push';
import { formatParisDate } from '@/lib/date-utils';
import { notify } from '@/lib/toast';

function since(value: string): string {
  return formatParisDate(value, { day: 'numeric', month: 'short' });
}

type Blocker = 'unsupported' | 'ios_not_installed' | 'denied' | null;

function blocker(): Blocker {
  if (detectPlatform() === 'ios' && !isPwaInstalled()) return 'ios_not_installed';
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission === 'denied' ? 'denied' : null;
}

export function DevicePush({ onDevicesChange }: { onDevicesChange: (count: number) => void }) {
  const { user } = useAuth();
  const [devices, setDevices] = useState<PushDevice[] | null>(null);
  const [thisId, setThisId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<Blocker>(null);

  useEffect(() => {
    if (devices) onDevicesChange(devices.length);
  }, [devices, onDevicesChange]);

  useEffect(() => {
    setBlocked(blocker());
    Promise.all([userApi.listPushDevices(), thisDeviceId()])
      .then(([list, id]) => {
        setDevices(list);
        setThisId(id);
      })
      .catch(() => setDevices([]));
  }, []);

  if (devices === null) return null;
  const active = devices.some((device) => device.id === thisId);

  const enable = async () => {
    setBusy(true);
    try {
      const id = await enableThisDevice();
      setThisId(id);
      setDevices(await userApi.listPushDevices());
    } catch (err) {
      setBlocked(blocker());
      notify.error(enableFailure(err));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    await disableThisDevice();
    setThisId(null);
    setDevices(devices.filter((device) => device.id !== thisId));
    setBusy(false);
  };

  const remove = async (device: PushDevice) => {
    if (device.id === thisId) return disable();
    try {
      await userApi.removePushDevice(device.id);
      setDevices(devices.filter((other) => other.id !== device.id));
    } catch (err) {
      notify.error(getApiErrorMessage(err, "L'appareil n'a pas pu être retiré."));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 gap-3">
          <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">Sur cet appareil</p>
            <p className="text-xs text-muted-foreground">
              {active
                ? 'Activées : vos alertes arrivent aussi en notification.'
                : 'Recevez vos alertes même quand Mariam est fermé.'}
            </p>
          </div>
        </div>
        {active ? (
          <Button variant="outline" size="sm" onClick={disable} disabled={busy}>
            Désactiver
          </Button>
        ) : (
          !blocked && (
            <Button size="sm" onClick={enable} disabled={busy} className="w-full gap-2 sm:w-auto">
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Recevoir les notifications sur cet appareil
            </Button>
          )
        )}
      </div>

      {!active && blocked === 'ios_not_installed' && (
        <p className="text-xs text-muted-foreground">
          Sur iPhone et iPad, installez d'abord Mariam sur l'écran d'accueil.{' '}
          <Link to={installPath(user)} className="font-medium text-primary hover:underline">
            Installer Mariam
          </Link>
        </p>
      )}
      {!active && blocked === 'unsupported' && (
        <p className="text-xs text-muted-foreground">
          Ce navigateur ne reçoit pas de notifications.
        </p>
      )}
      {!active && blocked === 'denied' && (
        <p className="text-xs text-muted-foreground">
          Les notifications sont bloquées pour Mariam dans ce navigateur. Autorisez-les dans ses
          réglages, puis revenez ici.
        </p>
      )}

      {devices.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {devices.map((device) => (
            <li key={device.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-foreground">
                  {device.device_name}
                  {device.id === thisId && (
                    <span className="ml-2 text-xs text-muted-foreground">Cet appareil</span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  Depuis le {since(device.created_at)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => remove(device)}
                disabled={busy}
                title="Retirer cet appareil"
                aria-label={`Retirer ${device.device_name}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
