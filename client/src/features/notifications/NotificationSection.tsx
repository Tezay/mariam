import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { userApi, type NotifPreferences } from '@/lib/api/user';
import { notify } from '@/lib/toast';
import { DevicePush } from './DevicePush';
import { DigestPreferences, PushPreferences, type SaveState } from './NotificationPreferences';

export function NotificationSection() {
  const { user } = useAuth();
  const scopes = [
    ...(user?.sites.length ? ['site' as const] : []),
    ...(user?.organizations.length ? ['org' as const] : []),
  ];
  const [prefs, setPrefs] = useState<NotifPreferences | null>(null);
  const [saveState, setSaveState] = useState<SaveState>(null);
  const [pushOn, setPushOn] = useState(false);

  useEffect(() => {
    userApi
      .getNotifPreferences()
      .then(setPrefs)
      .catch(() => setPrefs(null));
  }, []);

  if (!prefs) return null;

  // Saved on change, so each row says so itself: there is no save bar here.
  const save = async (patch: Partial<NotifPreferences>) => {
    const key = Object.keys(patch)[0] as keyof NotifPreferences;
    setPrefs((current) => current && { ...current, ...patch });
    setSaveState({ key, state: 'saving' });
    try {
      await userApi.updateNotifPreferences(patch);
      setSaveState({ key, state: 'saved' });
      setTimeout(() => setSaveState((current) => (current?.key === key ? null : current)), 2000);
    } catch {
      // This change only: another may have been saved meanwhile.
      setPrefs((current) => current && { ...current, [key]: prefs[key] });
      setSaveState(null);
      notify.error("La préférence n'a pas pu être enregistrée");
    }
  };

  return (
    <section id="notifications" className="scroll-mt-4 space-y-3">
      <h2 className="text-sm font-semibold text-foreground">Notifications</h2>
      <div className="rounded-xl border border-border bg-card p-4">
        <DevicePush onDevicesChange={(count) => setPushOn(count > 0)} />
      </div>
      <div className="rounded-xl border border-border bg-card p-4">
        <PushPreferences
          prefs={prefs}
          scopes={scopes}
          saveState={saveState}
          onChange={save}
          pushOn={pushOn}
        />
      </div>
      <h2 className="pt-3 text-sm font-semibold text-foreground">Adresse e-mail</h2>
      <div className="rounded-xl border border-border bg-card p-4">
        <DigestPreferences prefs={prefs} saveState={saveState} onChange={save} />
      </div>
    </section>
  );
}
