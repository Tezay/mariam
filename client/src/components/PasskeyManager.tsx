import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useIdentityConfirmed, useStepUp } from '@/hooks/useStepUp';
import { EndOtherDevicesBox } from '@/features/security/EndOtherDevicesBox';
import { useEndOtherDevices } from '@/hooks/useEndOtherDevices';
import { getApiErrorMessage } from '@/lib/api/errors';
import { userApi, type Passkey } from '@/lib/api/user';
import { formatParisDate } from '@/lib/date-utils';
import { passkeyRegistrationError } from '@/lib/passkey-errors';
import { registerPasskey } from '@/lib/passkey-registration';
import { signalAcceptedPasskeys } from '@/lib/passkey-signals';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Fingerprint, Trash2, Plus, AlertCircle, Check, Pencil, X } from 'lucide-react';

function formatDate(dateStr: string | null): string {
  if (!dateStr) return 'Jamais';
  return formatParisDate(dateStr, { day: 'numeric', month: 'long', year: 'numeric' });
}

export function PasskeyManager() {
  const { user, refreshUser } = useAuth();
  const confirmIdentity = useStepUp();
  const identityConfirmed = useIdentityConfirmed();
  const [passkeys, setPasskeys] = useState<Passkey[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRegistering, setIsRegistering] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deviceName, setDeviceName] = useState('');
  const [endOthers, setEndOthers] = useState(false);
  const endOtherDevices = useEndOtherDevices();
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  const passkeySupported = typeof window !== 'undefined' && !!window.PublicKeyCredential;
  const mfaEnabled = user?.mfa_enabled ?? false;

  const loadPasskeys = useCallback(async () => {
    try {
      setPasskeys((await userApi.listPasskeys()).items);
    } catch {
      // The list then shows empty.
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPasskeys();
  }, [loadPasskeys]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    if (!(await confirmIdentity({ description: "Avant d'enregistrer un nouvel appareil." }))) {
      return;
    }
    // The browser creates a passkey only in answer to a click, and the confirmation
    // dialog has used this one up.
    if (!identityConfirmed) {
      setMessage({
        type: 'success',
        text: 'Identité confirmée. Cliquez de nouveau pour enregistrer la passkey.',
      });
      return;
    }

    setIsRegistering(true);
    try {
      await registerPasskey({ deviceName: deviceName.trim() || undefined });

      setMessage({ type: 'success', text: 'Passkey enregistrée avec succès !' });
      setDeviceName('');
      await loadPasskeys();
      await refreshUser();
      if (endOthers) await endOtherDevices();

      setTimeout(() => {
        setDialogOpen(false);
        setMessage(null);
      }, 1500);
    } catch (err) {
      setMessage({ type: 'error', text: passkeyRegistrationError(err) });
    } finally {
      setIsRegistering(false);
    }
  };

  const handleRenameStart = (pk: Passkey) => {
    setRenameError(null);
    setEditingId(pk.id);
    setEditingName(pk.device_name || '');
  };

  const handleRenameCancel = () => {
    setEditingId(null);
    setEditingName('');
    setRenameError(null);
  };

  const handleRenameConfirm = async (pk: Passkey) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setRenameError('Le nom ne peut pas être vide');
      return;
    }
    try {
      const renamed = await userApi.renamePasskey(pk.id, trimmed);
      setPasskeys((prev) => prev.map((p) => (p.id === pk.id ? renamed : p)));
      setEditingId(null);
      setEditingName('');
      setRenameError(null);
    } catch (err: unknown) {
      setRenameError(getApiErrorMessage(err, 'Erreur lors du renommage'));
    }
  };

  const handleDelete = async (passkey: Passkey) => {
    if (editingId === passkey.id) handleRenameCancel();
    setDeleteError(null);

    // The server refuses it too; this explains why.
    if (passkeys.length === 1 && !mfaEnabled) {
      setDeleteError(
        'Impossible de supprimer la dernière passkey sans authentification par code active. ' +
          "Activez d'abord l'authentification par code."
      );
      return;
    }

    const answer = await confirmIdentity({
      title: `Supprimer « ${passkey.device_name || 'cet appareil'} »`,
      description: 'Cet appareil ne pourra plus servir à vous connecter.',
      confirmLabel: 'Supprimer',
      tone: 'destructive',
      offerToEndOthers: true,
    });
    if (!answer) return;

    try {
      await userApi.deletePasskey(passkey.id);
      setPasskeys((prev) => prev.filter((p) => p.id !== passkey.id));
      void signalAcceptedPasskeys();
      await refreshUser();
      if (answer.endOthers) await endOtherDevices();
    } catch (err: unknown) {
      setDeleteError(getApiErrorMessage(err, 'Erreur lors de la suppression'));
    }
  };

  if (!passkeySupported) {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
        Les passkeys ne sont pas supportées par ce navigateur.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {deleteError && (
        <div className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{deleteError}</span>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement...</p>
      ) : passkeys.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune passkey enregistrée.</p>
      ) : (
        <ul className="space-y-2">
          {passkeys.map((pk) => {
            const isLastAndNoTotp = passkeys.length === 1 && !mfaEnabled;
            const isEditing = editingId === pk.id;
            return (
              <li
                key={pk.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3"
              >
                <Fingerprint className="h-5 w-5 shrink-0 text-primary" />

                {isEditing ? (
                  <div className="flex flex-1 flex-col gap-1">
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleRenameConfirm(pk);
                          if (e.key === 'Escape') handleRenameCancel();
                        }}
                        maxLength={100}
                        autoFocus
                        className="h-7 py-0 text-sm"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0 text-green-600 hover:text-green-700"
                        onClick={() => handleRenameConfirm(pk)}
                        title="Confirmer"
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                        onClick={handleRenameCancel}
                        title="Annuler"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    {renameError && <p className="text-xs text-destructive">{renameError}</p>}
                  </div>
                ) : (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {pk.device_name || 'Appareil sans nom'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {pk.provider && `${pk.provider} · `}
                      Ajoutée le {formatDate(pk.created_at)}
                      {pk.last_used_at && ` · Utilisée le ${formatDate(pk.last_used_at)}`}
                    </p>
                  </div>
                )}

                {!isEditing && (
                  <div className="flex shrink-0 items-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => handleRenameStart(pk)}
                      title="Renommer cette passkey"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={
                        isLastAndNoTotp
                          ? 'cursor-not-allowed text-muted-foreground opacity-40'
                          : 'text-muted-foreground hover:text-destructive'
                      }
                      onClick={() => handleDelete(pk)}
                      title={
                        isLastAndNoTotp
                          ? "Activez l'authentification par code pour pouvoir supprimer"
                          : 'Supprimer cette passkey'
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          setMessage(null);
          setDeviceName('');
          setEndOthers(false);
        }}
      >
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" className="gap-2">
            <Plus className="h-4 w-4" />
            Ajouter une passkey
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Enregistrer une passkey</DialogTitle>
            <DialogDescription>
              Votre appareil (Touch ID, Face ID, Windows Hello…) sera utilisé pour vous
              authentifier.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleRegister} className="mt-2 space-y-4">
            {message && (
              <div
                className={`flex items-center gap-2 rounded-lg p-3 text-sm ${
                  message.type === 'success'
                    ? 'bg-green-500/10 text-green-600 dark:text-green-400'
                    : 'bg-destructive/10 text-destructive'
                }`}
              >
                {message.type === 'success' ? (
                  <Check className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                {message.text}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="deviceName">
                Nom de l'appareil <span className="text-muted-foreground">(optionnel)</span>
              </Label>
              <Input
                id="deviceName"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="ex : MacBook Pro, iPhone 15…"
                maxLength={100}
              />
            </div>

            <EndOtherDevicesBox checked={endOthers} onCheckedChange={setEndOthers} />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={isRegistering} className="gap-2">
                <Fingerprint className="h-4 w-4" />
                {isRegistering ? 'En attente…' : 'Enregistrer'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
