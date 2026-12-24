import { useEffect, useState } from 'react';
import { MonitorSmartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useStepUp } from '@/hooks/useStepUp';
import { getApiErrorMessage } from '@/lib/api/errors';
import { onWrite } from '@/lib/api/session';
import { userApi, type ConnectedDevice } from '@/lib/api/user';
import { formatParisDate } from '@/lib/date-utils';
import { notify } from '@/lib/toast';

const METHODS: Record<ConnectedDevice['method'], string> = {
  passkey: 'Passkey',
  password_totp: 'Mot de passe et code',
  password: 'Mot de passe',
  transfer: 'QR code',
  activation: 'Activation du compte',
};

function day(value: string): string {
  return formatParisDate(value, { day: 'numeric', month: 'short' });
}

export function ConnectedDevices() {
  const { logout } = useAuth();
  const confirmIdentity = useStepUp();
  const [devices, setDevices] = useState<ConnectedDevice[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const load = () =>
      userApi
        .listSessions()
        .then(setDevices)
        .catch(() => setDevices([]));
    load();
    // Signing devices out from another card of the page, after a change of second factor.
    return onWrite(load);
  }, []);

  if (devices === null) return null;
  const others = devices.filter((device) => !device.current);

  const end = async (device: ConnectedDevice) => {
    if (device.current) return logout();
    const confirmed = await confirmIdentity({
      title: `Déconnecter « ${device.device_label} »`,
      description: 'Cet appareil devra se reconnecter pour accéder à Mariam.',
      confirmLabel: 'Déconnecter',
      tone: 'destructive',
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await userApi.endSession(device.id);
      setDevices(devices.filter((other) => other.id !== device.id));
    } catch (err) {
      notify.error(getApiErrorMessage(err, "L'appareil n'a pas pu être déconnecté."));
    } finally {
      setBusy(false);
    }
  };

  const endOthers = async () => {
    const confirmed = await confirmIdentity({
      title: 'Déconnecter les autres appareils',
      description: 'Ils devront tous se reconnecter. Cet appareil reste connecté.',
      confirmLabel: 'Déconnecter',
      tone: 'destructive',
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await userApi.endOtherSessions();
      setDevices(devices.filter((device) => device.current));
    } catch (err) {
      notify.error(getApiErrorMessage(err, "Les appareils n'ont pas pu être déconnectés."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-start gap-2">
        <MonitorSmartphone className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div>
          <p className="font-medium text-foreground">Appareils connectés</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Les navigateurs où votre compte est ouvert. Déconnectez ceux que vous ne reconnaissez
            pas.
          </p>
        </div>
      </div>

      <ul className="divide-y divide-border rounded-lg border border-border">
        {devices.map((device) => (
          <li key={device.id} className="flex items-center gap-3 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-foreground">
                {device.device_label}
                {device.current && (
                  <span className="ml-2 text-xs text-muted-foreground">Cet appareil</span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {METHODS[device.method]} · connecté le {day(device.created_at)}
                {!device.current && `, actif le ${day(device.last_used_at)}`}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => end(device)} disabled={busy}>
              {device.current ? 'Se déconnecter' : 'Déconnecter'}
            </Button>
          </li>
        ))}
      </ul>

      {others.length > 1 && (
        <Button variant="outline" size="sm" onClick={endOthers} disabled={busy}>
          Déconnecter les autres appareils
        </Button>
      )}
    </div>
  );
}
