import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/contexts/AuthContext';
import type { Account } from '@/lib/api/user';
import { LANDING_PATH, installPath, placeGroups, sitePath } from '@/lib/dashboard-routes';
import { roleLabel } from '@/lib/roles';
import {
  APP_ENVIRONMENT,
  APP_VERSION,
  DOCUMENT_URLS,
  OPERATOR_NAME,
  SUPPORT_EMAIL,
} from '@/lib/runtime-config';
import { getApiErrorMessage } from '@/lib/api/errors';
import { userApi, type NotifPreferences } from '@/lib/api/user';
import { publicApi } from '@/lib/api/public';
import {
  DigestPreferences,
  PushPreferences,
  type SaveState,
} from '@/features/notifications/NotificationPreferences';
import { DevicePush } from '@/features/notifications/DevicePush';
import { notify } from '@/lib/toast';
import { nowInstant } from '@/lib/date-utils';
import { usePwaInstall } from '@/contexts/PwaInstallContext';
import { useStepUp } from '@/hooks/useStepUp';
import { useUpdateUiPreferences } from '@/hooks/useUiPreferences';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/PasswordInput';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Mail,
  Calendar,
  Clock,
  Key,
  AlertCircle,
  AppWindow,
  Check,
  ClipboardCopy,
  Compass,
  FileText,
  Fingerprint,
  FlaskConical,
  MonitorSmartphone,
  Pencil,
  Server,
  Smartphone,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { PasskeyManager } from '@/components/PasskeyManager';
import { ProfileDialog } from '@/pages/account/ProfileDialog';
import { SecurityLock } from '@/features/security/SecurityLock';
import { TotpManager } from '@/components/TotpManager';
import {
  startAuthentication,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { useOptionalPlace } from '@/contexts/PlaceContext';

function NotificationSection() {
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
    setPrefs({ ...prefs, ...patch });
    setSaveState({ key, state: 'saving' });
    try {
      await userApi.updateNotifPreferences(patch);
      setSaveState({ key, state: 'saved' });
      setTimeout(() => setSaveState((current) => (current?.key === key ? null : current)), 2000);
    } catch {
      setPrefs(prefs);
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
      <h2 className="pt-3 text-sm font-semibold text-foreground">Email</h2>
      <div className="rounded-xl border border-border bg-card p-4">
        <DigestPreferences prefs={prefs} saveState={saveState} onChange={save} />
      </div>
    </section>
  );
}

function AppInstallSection() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { isInstalled } = usePwaInstall();

  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold text-foreground">Application</h2>

      {isInstalled ? (
        <div className="flex items-center gap-3 rounded-lg border border-green-500/20 bg-green-500/10 p-4">
          <Check className="h-5 w-5 shrink-0 text-green-600 dark:text-green-400" />
          <div>
            <p className="font-medium text-green-800 dark:text-green-300">Application installée</p>
            <p className="text-xs text-green-700 dark:text-green-400">
              Vous l'utilisez en ce moment sur cet appareil.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
          <p className="text-sm text-muted-foreground">
            Installez Mariam sur votre appareil pour un accès rapide sans passer par le navigateur.
          </p>
          <Button onClick={() => navigate(installPath(user))} className="gap-2">
            <Smartphone className="h-4 w-4" />
            Installer l'application
          </Button>
        </div>
      )}
    </section>
  );
}

function TourSection() {
  const navigate = useNavigate();
  const update = useUpdateUiPreferences();
  const place = useOptionalPlace()?.place;

  const replay = () =>
    update.mutate(
      { tour_done: false, tour_catalog_done: false, tour_stats_done: false },
      {
        onSuccess: () =>
          navigate(place?.kind === 'site' ? sitePath(place, '/calendar') : LANDING_PATH),
      }
    );

  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold text-foreground">Visite guidée</h2>

      <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
        <p className="text-sm text-muted-foreground">
          Revoyez la présentation du tableau de bord, du catalogue et des statistiques.
        </p>
        <Button onClick={replay} disabled={update.isPending} className="gap-2">
          <Compass className="h-4 w-4" />
          Rejouer la visite
        </Button>
      </div>
    </section>
  );
}

type VerificationMethod = 'totp' | 'passkey';

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">{title}</h3>
      {children}
    </section>
  );
}

function placeLabels(account: Account): string[] {
  return placeGroups(account).flatMap((group) => [
    ...(group.supervised ? [`${group.organization.name} · Supervision`] : []),
    ...group.sites.map((site) => `${site.name} · ${roleLabel(site.role)}`),
  ]);
}

function PrivacyDialog({ tenant }: { tenant?: string | null }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          Vos données et confidentialité
        </button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Vos données</DialogTitle>
          <DialogDescription>
            Données traitées dans le cadre de votre compte, durées de conservation et destinataires.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1 text-sm leading-relaxed text-muted-foreground">
          <Block title="Finalités">
            <p>
              Ces données permettent de vous donner accès à l’outil, d’attribuer les publications à
              leur auteur, de sécuriser le service et de vous prévenir de l’échéance de l’abonnement
              des sites que vous administrez.
            </p>
          </Block>

          <Block title="Données du compte">
            <p>
              Email, nom, rôle, site ou organisation de rattachement, dates d’activation et de
              dernière connexion.
            </p>
          </Block>

          <Block title="Journal d’activité">
            <p>
              Chaque action effectuée sur le service est enregistrée avec sa date, votre adresse IP
              et votre navigateur. Ce journal est conservé 6 mois, puis supprimé automatiquement.
            </p>
          </Block>

          <Block title="Fin d’accès">
            <p>
              Lorsque votre établissement ferme votre compte, ses données sont supprimées, puis
              disparaissent des sauvegardes 30 jours plus tard. Les entrées de journal déjà écrites
              suivent leur propre durée de six mois.
            </p>
          </Block>

          <Block title="Responsable du traitement">
            <p>
              {tenant ?? 'Votre établissement'} décide qui dispose d’un compte et pour quelles
              missions, et reste responsable du traitement de ces données. Toute demande d’accès, de
              rectification ou de suppression lui revient. {OPERATOR_NAME || 'L’éditeur du service'}{' '}
              intervient comme sous-traitant et agit sur ses instructions.
            </p>
          </Block>

          <Block title="Sous-traitants ultérieurs">
            <p>
              La liste des sous-traitants ultérieurs (hébergement, stockage, envoi des e-mails,
              acheminement des connexions), leur localisation et leurs garanties{' '}
              {DOCUMENT_URLS.dpa ? (
                <>
                  figurent dans l’
                  <a
                    className="text-primary underline"
                    href={DOCUMENT_URLS.dpa}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    accord de sous-traitance
                  </a>
                  .
                </>
              ) : (
                'sont communiquées à votre établissement sur demande.'
              )}
            </p>
          </Block>

          <Block title="Mesures de sécurité">
            <ul className="ml-4 list-disc space-y-1">
              <li>Connexions chiffrées (TLS).</li>
              <li>Double authentification disponible, par application ou par passkey.</li>
              <li>
                Les mots de passe ne sont jamais conservés en clair et les secrets de double
                authentification sont chiffrés en base.
              </li>
              <li>
                Sauvegardes quotidiennes de la base de données, chiffrées et conservées 30 jours.
              </li>
            </ul>
          </Block>

          <div className="space-y-2 border-t border-border pt-4">
            <p>
              {SUPPORT_EMAIL && (
                <>
                  Pour toute question sur le service ou sur ce traitement, écrivez à{' '}
                  <a className="text-primary underline" href={`mailto:${SUPPORT_EMAIL}`}>
                    {SUPPORT_EMAIL}
                  </a>
                  .{' '}
                </>
              )}
              Les demandes portant sur vos droits doivent être adressées à{' '}
              {tenant ?? 'votre établissement'}.
            </p>
            <p>
              Les visiteurs des pages de menu relèvent d’un traitement distinct, décrit dans la{' '}
              <a
                className="text-primary underline"
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
              >
                notice de confidentialité publique
              </a>
              .
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AboutDialog({ places }: { places: string[] }) {
  const { isInstalled } = usePwaInstall();
  const [open, setOpen] = useState(false);
  const [serverVersion, setServerVersion] = useState<string | null>(null);

  useEffect(() => {
    if (!open || serverVersion) return;
    let active = true;
    publicApi
      .getServerVersion()
      .then((version) => {
        if (active) setServerVersion(version);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, serverVersion]);

  const copyDiagnostics = async () => {
    const lines = [
      'Mariam - informations de diagnostic',
      `Client : ${APP_VERSION}`,
      `Serveur : ${serverVersion ?? 'indisponible'}`,
      `Environnement : ${APP_ENVIRONMENT}`,
      `Accès : ${places.join(', ') || '—'}`,
      `Affichage : ${isInstalled ? 'application installée' : 'navigateur'}`,
      `Navigateur : ${navigator.userAgent}`,
      `Horodatage : ${nowInstant().toISOString()}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      notify.success('Informations copiées', 'Collez-les dans votre message au support.');
    } catch {
      notify.error('Copie impossible', 'Votre navigateur a refusé l’accès au presse-papiers.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <Wrench className="h-3.5 w-3.5 shrink-0" />
          Mariam {APP_VERSION}
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>À propos</DialogTitle>
          <DialogDescription>
            Version en service sur cette instance. Joignez ces informations à toute demande
            d’assistance.
          </DialogDescription>
        </DialogHeader>

        <dl className="divide-y divide-border rounded-xl border border-border">
          <DetailRow icon={AppWindow} label="Client" value={APP_VERSION} />
          <DetailRow icon={Server} label="Serveur" value={serverVersion} />
          {APP_ENVIRONMENT !== 'production' && (
            <DetailRow icon={FlaskConical} label="Environnement" value={APP_ENVIRONMENT} />
          )}
          <DetailRow
            icon={MonitorSmartphone}
            label="Affichage"
            value={isInstalled ? 'Application installée' : 'Navigateur'}
          />
        </dl>

        <Button variant="outline" size="sm" onClick={copyDiagnostics} className="w-full gap-2">
          <ClipboardCopy className="h-4 w-4" />
          Copier les infos de diagnostic
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <dt className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
        <Icon className="h-4 w-4 shrink-0" />
        {label}
      </dt>
      <dd className="break-words text-sm font-medium text-foreground sm:text-right">
        {value || '—'}
      </dd>
    </div>
  );
}

export function AccountPage() {
  const { user } = useAuth();
  const confirmIdentity = useStepUp();
  const places = user ? placeLabels(user) : [];
  const groups = user ? placeGroups(user) : [];
  // The privacy notice names who decides on accounts: one organization, or none to name.
  const tenant = groups.length === 1 ? groups[0].organization.name : null;

  const hasMfa = user?.mfa_enabled ?? false;
  const hasPasskeys = (user?.passkeys_count ?? 0) > 0;
  const passkeySupported = typeof window !== 'undefined' && !!window.PublicKeyCredential;

  const defaultMethod: VerificationMethod = hasMfa ? 'totp' : 'passkey';
  const canUseBoth = hasMfa && hasPasskeys && passkeySupported;

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [verificationMethod, setVerificationMethod] = useState<VerificationMethod>(defaultMethod);
  const withPasskey =
    hasPasskeys && passkeySupported && (!hasMfa || verificationMethod === 'passkey');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const resetForm = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setMfaCode('');
    setVerificationMethod(hasMfa ? 'totp' : 'passkey');
    setMessage(null);
  };

  const validatePasswords = (): string | null => {
    if (newPassword !== confirmPassword) return 'Les mots de passe ne correspondent pas';
    if (newPassword.length < 12) return 'Le mot de passe doit contenir au moins 12 caractères';
    return null;
  };

  const handleChangeWithTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validatePasswords();
    if (validationError) {
      setMessage({ type: 'error', text: validationError });
      return;
    }
    if (mfaCode.length !== 6) {
      setMessage({ type: 'error', text: 'Le code doit contenir 6 chiffres' });
      return;
    }

    setIsSubmitting(true);
    setMessage(null);
    try {
      await userApi.changePassword(currentPassword, newPassword, mfaCode);
      setMessage({ type: 'success', text: 'Mot de passe modifié avec succès' });
      resetForm();
      setTimeout(() => {
        setIsDialogOpen(false);
        setMessage(null);
      }, 2000);
    } catch (err: unknown) {
      setMessage({ type: 'error', text: getApiErrorMessage(err, 'Erreur lors du changement') });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangeWithPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validatePasswords();
    if (validationError) {
      setMessage({ type: 'error', text: validationError });
      return;
    }

    setIsSubmitting(true);
    setMessage(null);
    try {
      const { options, challenge_token } = await userApi.passwordOptions(currentPassword);

      const credential = await startAuthentication({
        optionsJSON: options as unknown as PublicKeyCredentialRequestOptionsJSON,
      });

      await userApi.changePasswordWithPasskey(newPassword, challenge_token, credential);

      setMessage({ type: 'success', text: 'Mot de passe modifié avec succès' });
      resetForm();
      setTimeout(() => {
        setIsDialogOpen(false);
        setMessage(null);
      }, 2000);
    } catch (err: unknown) {
      if ((err as { name?: string }).name === 'NotAllowedError') {
        setMessage({ type: 'error', text: 'Authentification annulée. Réessayez.' });
      } else {
        setMessage({ type: 'error', text: getApiErrorMessage(err, 'Erreur lors du changement') });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const editProfile = async () => {
    if (await confirmIdentity({ description: 'Pour modifier votre profil.' })) {
      setIsProfileOpen(true);
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'Non disponible';
    return new Date(dateStr).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="container-mariam py-6">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">
            {(user?.username || user?.email || '?').charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
              {user?.username || user?.email || 'Mon compte'}
            </h1>
            <p className="mt-0.5 break-all text-sm text-muted-foreground">{user?.email}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {places.map((place) => (
                <span
                  key={place}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground"
                >
                  {place}
                </span>
              ))}
            </div>
          </div>
          <Button
            variant="outline"
            className="w-10 shrink-0 px-0 sm:w-auto sm:px-4"
            aria-label="Modifier mon profil"
            onClick={editProfile}
          >
            <Pencil className="h-4 w-4" />
            <span className="hidden sm:inline">Modifier mon profil</span>
          </Button>
        </div>
        <ProfileDialog open={isProfileOpen} onOpenChange={setIsProfileOpen} />

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Compte</h2>
          <dl className="divide-y divide-border rounded-xl border border-border bg-card">
            <DetailRow icon={Mail} label="Email" value={user?.email} />
            <DetailRow
              icon={Calendar}
              label="Compte activé le"
              value={formatDate(user?.created_at || null)}
            />
            <DetailRow
              icon={Clock}
              label="Dernière connexion"
              value={formatDate(user?.last_login || null)}
            />
          </dl>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Sécurité</h2>

          <SecurityLock>
            <TotpManager />

            <div className="space-y-3 rounded-lg border border-border bg-card p-4">
              <div className="flex items-center gap-2">
                <Fingerprint className="h-5 w-5 shrink-0 text-primary" />
                <div>
                  <p className="font-medium text-foreground">Passkeys (Touch ID, Face ID…)</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Connectez-vous sans code, avec votre empreinte digitale ou visage.
                  </p>
                </div>
              </div>
              <PasskeyManager />
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center">
              <div>
                <p className="font-medium text-foreground">Mot de passe</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Changez régulièrement votre mot de passe pour sécuriser votre compte.
                </p>
              </div>

              <Dialog
                open={isDialogOpen}
                onOpenChange={(open) => {
                  setIsDialogOpen(open);
                  if (!open) resetForm();
                }}
              >
                <DialogTrigger asChild>
                  <Button variant="outline" className="shrink-0 gap-2">
                    <Key className="h-4 w-4" />
                    Modifier
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>Modifier le mot de passe</DialogTitle>
                    <DialogDescription>
                      {canUseBoth
                        ? 'Entrez vos mots de passe, puis choisissez comment vérifier votre identité.'
                        : hasMfa
                          ? 'Entrez votre mot de passe actuel, le nouveau, et le code de votre application.'
                          : 'Entrez votre mot de passe actuel et le nouveau, puis confirmez avec votre appareil.'}
                    </DialogDescription>
                  </DialogHeader>

                  <form
                    method="post"
                    onSubmit={withPasskey ? handleChangeWithPasskey : handleChangeWithTotp}
                    className="grid gap-4"
                  >
                    {/* Tells a password manager which saved entry the new password replaces. */}
                    <input
                      type="email"
                      autoComplete="username"
                      value={user?.email ?? ''}
                      readOnly
                      hidden
                    />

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

                    <div className="space-y-3">
                      <div className="space-y-2">
                        <Label htmlFor="currentPassword">Mot de passe actuel</Label>
                        <PasswordInput
                          id="currentPassword"
                          autoComplete="current-password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="newPassword">Nouveau mot de passe</Label>
                        <PasswordInput
                          id="newPassword"
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          minLength={12}
                        />
                        <p className="text-xs text-muted-foreground">
                          Min. 12 caractères, majuscule, minuscule, chiffre, symbole.
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="confirmPassword">Confirmer</Label>
                        <PasswordInput
                          id="confirmPassword"
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    {canUseBoth && (
                      <div className="flex overflow-hidden rounded-xl border border-border text-sm">
                        <button
                          type="button"
                          onClick={() => setVerificationMethod('totp')}
                          className={`flex-1 px-3 py-2 transition-colors ${
                            verificationMethod === 'totp'
                              ? 'bg-primary font-medium text-primary-foreground'
                              : 'bg-muted/30 text-muted-foreground hover:bg-muted/60'
                          }`}
                        >
                          Code application
                        </button>
                        <button
                          type="button"
                          onClick={() => setVerificationMethod('passkey')}
                          className={`flex-1 border-l border-border px-3 py-2 transition-colors ${
                            verificationMethod === 'passkey'
                              ? 'bg-primary font-medium text-primary-foreground'
                              : 'bg-muted/30 text-muted-foreground hover:bg-muted/60'
                          }`}
                        >
                          Cet appareil
                        </button>
                      </div>
                    )}

                    {hasMfa && (!canUseBoth || verificationMethod === 'totp') && (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="mfaCode">Code à 6 chiffres</Label>
                          <Input
                            id="mfaCode"
                            value={mfaCode}
                            onChange={(e) =>
                              setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            placeholder="000000"
                            maxLength={6}
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            className="text-center font-mono text-lg tracking-widest"
                            required
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setIsDialogOpen(false)}
                          >
                            Annuler
                          </Button>
                          <Button type="submit" disabled={isSubmitting || mfaCode.length !== 6}>
                            {isSubmitting ? 'Enregistrement…' : 'Enregistrer'}
                          </Button>
                        </div>
                      </div>
                    )}

                    {withPasskey && (
                      <div className="space-y-4">
                        <p className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Fingerprint className="h-4 w-4 shrink-0 text-primary" />
                          Votre appareil vous demandera de confirmer votre identité.
                        </p>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setIsDialogOpen(false)}
                          >
                            Annuler
                          </Button>
                          <Button
                            type="submit"
                            disabled={
                              isSubmitting || !currentPassword || !newPassword || !confirmPassword
                            }
                            className="gap-2"
                          >
                            <Fingerprint className="h-4 w-4" />
                            {isSubmitting ? 'Vérification…' : 'Confirmer avec cet appareil'}
                          </Button>
                        </div>
                      </div>
                    )}
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </SecurityLock>
        </section>

        {/* Personal by nature, so they live with the account rather than with the site. */}
        <NotificationSection />

        {!!user?.sites.length && (
          <>
            <AppInstallSection />
            <TourSection />
          </>
        )}

        {/* Not role-gated, unlike the section above: every account is audited. */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-4">
          <PrivacyDialog tenant={tenant} />
          {DOCUMENT_URLS.legalNotice && (
            <a
              href={DOCUMENT_URLS.legalNotice}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              Mentions légales
            </a>
          )}
          <AboutDialog places={places} />
        </div>
      </div>
    </div>
  );
}
