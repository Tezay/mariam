import { useState, useEffect, useCallback } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/contexts/AuthContext';
import { QRCodeSVG } from 'qrcode.react';
import { authApi } from '@/lib/api/auth';
import { getApiErrorMessage, isConfirmationRequired } from '@/lib/api/errors';
import { notify } from '@/lib/toast';
import { needsSecuritySetup } from '@/hooks/useSecurityOnboarding';
import { markInstallSeen } from '@/hooks/usePwaOnboarding';
import { useIdentityConfirmed, useStepUp } from '@/hooks/useStepUp';
import { detectPlatform } from '@/lib/app-install';
import { dashboardApp, type DashboardApp } from '@/lib/app-manifest';
import { installPath } from '@/lib/dashboard-routes';
import { useInstallMethod, usePwaInstall } from '@/contexts/PwaInstallContext';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import {
  Smartphone,
  BellRing,
  PackageX,
  Zap,
  RefreshCw,
  CheckCircle,
  Copy,
  Check,
  Share,
  Ellipsis,
  EllipsisVertical,
  SquarePlus,
} from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';

function SkipButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" onClick={onClick}>
      Passer
    </Button>
  );
}

function IconHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
        <Smartphone className="h-8 w-8 text-primary" />
      </div>
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
    </div>
  );
}

function IosInstructions({ app, onDone }: { app: DashboardApp; onDone: () => void }) {
  const method = useInstallMethod();

  return (
    <div className="w-full max-w-2xl space-y-6 rounded-lg border border-border bg-card p-8 shadow-lg">
      <IconHeader
        title={`Installez ${app.name}`}
        subtitle="Ouvrez-la depuis votre écran d'accueil et recevez les alertes en notification."
      />

      {method === 'open-in-safari' && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-800 dark:text-amber-300">
          Pour installer l'application, ouvrez cette page dans <strong>Safari</strong>.
        </div>
      )}

      <div className="flex flex-col gap-3">
        <Step
          number={1}
          text={
            <span className="inline-flex flex-wrap items-center gap-1">
              Appuyez sur <Ellipsis className="inline h-4 w-4 shrink-0" /> à côté de l'adresse, puis
              sur <Share className="inline h-4 w-4 shrink-0" /> <strong>Partager</strong>
            </span>
          }
        />
        <Step
          number={2}
          text={
            <span className="inline-flex flex-wrap items-center gap-1">
              Sélectionnez <SquarePlus className="inline h-4 w-4 shrink-0" />{' '}
              <strong>Sur l'écran d'accueil</strong>
            </span>
          }
        />
        <Step
          number={3}
          text={
            <>
              Appuyez sur <strong>Ajouter</strong>
            </>
          }
        />
        <Step
          number={4}
          text={
            <>
              Lancez <strong>{app.title}</strong> depuis votre écran d'accueil
            </>
          }
        />
      </div>

      <div className="flex flex-col items-center gap-3">
        <Button className="w-full gap-2" onClick={onDone}>
          <CheckCircle className="h-4 w-4" />
          J'ai installé l'application
        </Button>
        <SkipButton onClick={onDone} />
      </div>
    </div>
  );
}

function AndroidInstructions({ app, onDone }: { app: DashboardApp; onDone: () => void }) {
  const method = useInstallMethod();
  const { triggerInstall } = usePwaInstall();
  const [installing, setInstalling] = useState(false);

  const handleInstall = async () => {
    setInstalling(true);
    const outcome = await triggerInstall();
    setInstalling(false);
    if (outcome === 'accepted') onDone();
  };

  return (
    <div className="w-full max-w-sm space-y-6 rounded-lg border border-border bg-card p-8 shadow-lg">
      <IconHeader
        title={`Installez ${app.name}`}
        subtitle="Ouvrez-la depuis votre écran d'accueil et recevez les alertes en notification."
      />

      <div className="flex flex-col gap-3">
        {method === 'offer' ? (
          <>
            <Step number={1} text={<>Appuyez sur le bouton ci-dessous</>} />
            <Step
              number={2}
              text={
                <>
                  Confirmez en appuyant sur <strong>« Installer »</strong>
                </>
              }
            />
          </>
        ) : (
          <>
            <Step
              number={1}
              text={
                <span className="inline-flex flex-wrap items-center gap-1">
                  Ouvrez le menu <EllipsisVertical className="inline h-4 w-4 shrink-0" /> du
                  navigateur
                </span>
              }
            />
            <Step
              number={2}
              text={
                <>
                  Choisissez <strong>Installer l'application</strong> ou{' '}
                  <strong>Ajouter à l'écran d'accueil</strong>
                </>
              }
            />
          </>
        )}
        <Step
          number={3}
          text={
            <>
              Lancez <strong>{app.title}</strong> depuis votre écran d'accueil
            </>
          }
        />
      </div>

      <div className="flex flex-col items-center gap-3">
        {method === 'offer' && (
          <Button className="w-full gap-2" onClick={handleInstall} disabled={installing}>
            <Smartphone className="h-4 w-4" />
            {installing ? 'Installation...' : 'Installer maintenant'}
          </Button>
        )}
        <SkipButton onClick={onDone} />
      </div>
    </div>
  );
}

// The phone inherits what is left of this session's confirmation: enough for
// the code to be scanned as it expires, and a passkey registered after that.
const HAND_OVER_HEADROOM_MS = 7 * 60 * 1000;

function DesktopInstructions({ app, onDone }: { app: DashboardApp; onDone: () => void }) {
  const { user } = useAuth();
  const confirmIdentity = useStepUp();
  const confirmedForHandOver = useIdentityConfirmed(HAND_OVER_HEADROOM_MS);
  // The server asks nothing of an account without a second factor.
  const unenrolled = needsSecuritySetup(user);
  // Decided once: a confirmation should answer a click, not the page opening.
  const [showsAtOnce] = useState(() => unenrolled || confirmedForHandOver);
  const [asksConfirmation, setAsksConfirmation] = useState(!showsAtOnce);
  const [transferToken, setTransferToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const generateToken = useCallback(async () => {
    setIsGenerating(true);
    try {
      const { transfer_token, expires_in } = await authApi.generateSessionTransfer();
      setTransferToken(transfer_token);
      setExpiresAt(Date.now() + expires_in * 1000);
      setSecondsLeft(expires_in);
      setAsksConfirmation(false);
    } catch (error) {
      if (!isConfirmationRequired(error)) {
        notify.error(getApiErrorMessage(error, "Le QR code n'a pas pu être créé."));
      }
      setAsksConfirmation(true);
    } finally {
      setIsGenerating(false);
    }
  }, []);

  const showQrCode = async () => {
    const confirmed =
      unenrolled ||
      (await confirmIdentity(
        {
          title: 'Afficher le QR code',
          description:
            "Ce code ouvre votre session sur un autre appareil. Confirmez votre identité pour l'afficher.",
          confirmLabel: 'Afficher',
        },
        HAND_OVER_HEADROOM_MS
      ));
    if (confirmed) await generateToken();
  };

  useEffect(() => {
    if (showsAtOnce) generateToken();
  }, [showsAtOnce, generateToken]);

  useEffect(() => {
    if (!expiresAt) return;
    const interval = setInterval(() => {
      const left = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  const qrUrl = transferToken ? `${window.location.origin}/admin/setup#${transferToken}` : null;

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const expired = secondsLeft === 0 && transferToken !== null;

  const handleCopy = async () => {
    if (!qrUrl) return;
    await navigator.clipboard.writeText(qrUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const supervision = app.prefix === '/org';
  const benefits = [
    {
      icon: BellRing,
      title: 'Les alertes, sur votre téléphone',
      text: supervision
        ? 'Un site en service sans menu ? Vous le savez tout de suite.'
        : 'Menu de demain pas prêt, service sans menu : vous êtes prévenu à temps.',
    },
    ...(supervision
      ? []
      : [
          {
            icon: PackageX,
            title: 'Les ruptures, depuis la salle',
            text: 'Un plat épuisé se signale en plein service.',
          },
        ]),
    {
      icon: Zap,
      title: 'Ouvert en un geste',
      text: "Directement depuis l'écran d'accueil.",
    },
  ];

  return (
    <div className="w-full max-w-3xl rounded-xl border border-border bg-card p-6 shadow-lg sm:p-8">
      <div className="grid items-center gap-8 sm:grid-cols-[1fr_auto]">
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-semibold text-foreground">Installez {app.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Sur votre téléphone, Mariam vous suit jusqu'en salle.
            </p>
          </div>
          <ul className="space-y-4">
            {benefits.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{title}</p>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col items-center gap-3">
          <div className="relative h-[372px] w-[180px] rounded-[2.5rem] bg-zinc-900 p-[7px] shadow-xl ring-1 ring-zinc-700 dark:ring-zinc-600">
            <span className="absolute -left-[3px] top-24 h-10 w-[3px] rounded-l bg-zinc-700" />
            <span className="absolute -right-[3px] top-28 h-14 w-[3px] rounded-r bg-zinc-700" />
            <div className="relative flex h-full flex-col items-center overflow-hidden rounded-[2.1rem] bg-gradient-to-b from-primary/25 via-background to-background px-2.5 pt-3">
              <span className="h-[18px] w-16 rounded-full bg-zinc-900" />
              <div
                aria-hidden="true"
                className="mt-4 flex w-full items-center gap-2 rounded-2xl bg-card/90 px-2.5 py-2 shadow-md ring-1 ring-border motion-safe:duration-700 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-3"
              >
                <BellRing className="h-3.5 w-3.5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="text-[0.625rem] font-semibold leading-tight text-foreground">
                    {supervision ? 'Service sans menu' : 'Menu de demain non préparé'}
                  </p>
                  <p className="text-[0.5625rem] leading-tight text-muted-foreground">
                    Mariam · maintenant
                  </p>
                </div>
              </div>
              <div className="flex flex-1 flex-col items-center justify-center gap-2">
                {asksConfirmation ? (
                  <div className="flex flex-col items-center gap-2 px-1 text-center">
                    <p className="text-[0.6875rem] text-muted-foreground">
                      Ce code ouvre votre session sur votre téléphone.
                    </p>
                    <Button size="sm" onClick={showQrCode}>
                      Afficher
                    </Button>
                  </div>
                ) : (
                  <div className="relative rounded-xl bg-white p-2 shadow-sm">
                    {isGenerating || !qrUrl ? (
                      <div className="flex h-[132px] w-[132px] items-center justify-center">
                        <Spinner className="size-6 text-primary" />
                      </div>
                    ) : (
                      <QRCodeSVG
                        value={qrUrl}
                        size={132}
                        bgColor="#ffffff"
                        fgColor="#093EAA"
                        level="M"
                      />
                    )}
                    {expired && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-background/90">
                        <p className="text-xs font-medium">Code expiré</p>
                        <Button size="sm" variant="outline" onClick={showQrCode} className="gap-1">
                          <RefreshCw className="h-3 w-3" /> Régénérer
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                {qrUrl && !expired && !asksConfirmation && (
                  <p className="text-[0.625rem] text-muted-foreground">
                    Expire dans{' '}
                    <span className="font-mono">
                      {mm}:{ss}
                    </span>
                  </p>
                )}
              </div>
              <span className="mb-2 h-1 w-16 rounded-full bg-foreground/40" />
            </div>
          </div>
          {qrUrl && !expired && !asksConfirmation && (
            <Button variant="outline" size="sm" onClick={handleCopy} className="gap-1.5">
              {copied ? (
                <Check className="h-3.5 w-3.5 text-green-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? 'Lien copié' : 'Copier le lien'}
            </Button>
          )}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4 border-t pt-4">
        <p className="text-sm text-muted-foreground">
          Scannez avec l'appareil photo, puis laissez-vous guider.
        </p>
        <SkipButton onClick={onDone} />
      </div>
    </div>
  );
}

function Step({ number, text }: { number: number; text: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
        {number}
      </span>
      <p className="text-sm leading-relaxed">{text}</p>
    </div>
  );
}

export function InstallPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const app = dashboardApp(pathname);
  const holds = app?.prefix === '/org' ? user?.organizations.length : user?.sites.length;

  if (!app) return <Navigate to="/admin/install" replace />;
  if (!holds && installPath(user) !== pathname) {
    return <Navigate to={installPath(user)} replace />;
  }

  const platform = detectPlatform();
  const handleDone = () => {
    markInstallSeen();
    navigate(app.prefix, { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 py-8">
      <Logo className="h-16 w-auto" />

      {platform === 'ios' && <IosInstructions app={app} onDone={handleDone} />}
      {platform === 'android' && <AndroidInstructions app={app} onDone={handleDone} />}
      {platform === 'desktop' && <DesktopInstructions app={app} onDone={handleDone} />}
    </div>
  );
}
