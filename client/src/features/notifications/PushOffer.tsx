import { useEffect, useState } from 'react';
import { BellRing, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { enableThisDevice, thisDeviceId } from '@/lib/account-push';
import { detectPlatform, isPwaInstalled } from '@/lib/app-install';
import { isPushSupported } from '@/lib/push';
import { notify } from '@/lib/toast';

const DISMISSED_KEY = 'mariam-push-offer-dismissed';
const ASK_AGAIN_AFTER_MS = 30 * 24 * 3600 * 1000;

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY));
    return Boolean(at) && Date.now() - at < ASK_AGAIN_AFTER_MS;
  } catch {
    return false;
  }
}

function dismiss(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
  } catch {
    // Without storage the offer comes back on the next visit, nothing worse.
  }
}

/** Offered on every browser of the account that does not receive notifications yet. */
async function shouldOffer(): Promise<boolean> {
  if (detectPlatform() === 'ios' && !isPwaInstalled()) return false;
  if (!isPushSupported() || Notification.permission === 'denied') return false;
  if (dismissedRecently()) return false;
  return (await thisDeviceId()) === null;
}

export function PushOffer() {
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    shouldOffer()
      .then((offer) => live && setShown(offer))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (!shown) return null;

  const enable = async () => {
    setBusy(true);
    try {
      await enableThisDevice();
      notify.success('Notifications activées sur cet appareil');
      setShown(false);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Les notifications ne sont pas activées.');
    } finally {
      setBusy(false);
    }
  };

  const later = () => {
    dismiss();
    setShown(false);
  };

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-primary/5 px-4 py-2.5 text-sm sm:px-6"
    >
      <BellRing className="h-4 w-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-foreground">
        Recevez les alertes de Mariam sur cet appareil, même quand l'onglet est fermé.
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <Button variant="ghost" size="sm" onClick={later} disabled={busy}>
          Plus tard
        </Button>
        <Button size="sm" onClick={enable} disabled={busy} className="gap-2">
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Activer
        </Button>
      </div>
    </div>
  );
}
