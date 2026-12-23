import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '@/contexts/AuthContext';
import { useLinkToken } from '@/hooks/useLinkToken';
import { authApi, type ActivationLink } from '@/lib/api/auth';
import { userApi } from '@/lib/api/user';
import { getApiErrorMessage } from '@/lib/api/errors';
import { DISPLAY_NAME_RULE, parseDisplayName } from '@/lib/display-name';
import { EMAIL_RULE, canonicalEmail } from '@/lib/email-address';
import { roleLabel } from '@/lib/roles';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/PasswordInput';
import { Logo } from '@/components/Logo';
import { X } from 'lucide-react';
import {
  SecondFactorSetup,
  type SecondFactorEnrolment,
} from '@/features/security/SecondFactorSetup';
import {
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from '@simplewebauthn/browser';
import { PageLoader } from '@/components/PageLoader';
import { LANDING_PATH, orgPath, sitePath } from '@/lib/dashboard-routes';

type Step = 'loading' | 'invalid' | 'password' | 'second-factor';

export function Activate() {
  const token = useLinkToken();
  const navigate = useNavigate();
  const { user, isLoading: sessionLoading, signIn, logout } = useAuth();

  const [step, setStep] = useState<Step>('loading');
  const [linkInfo, setLinkInfo] = useState<ActivationLink | null>(null);

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [qrCode, setQrCode] = useState('');
  const [mfaSecret, setMfaSecret] = useState('');
  const [setupToken, setSetupToken] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const checkLink = async () => {
      if (!token) {
        setStep('invalid');
        return;
      }
      try {
        const data = await authApi.checkActivationLink(token);
        setLinkInfo(data);
        setEmail(data.email || '');
        setStep('password');
      } catch {
        setStep('invalid');
      }
    };
    checkLink();
  }, [token]);

  const validatePassword = (pwd: string) => {
    const errors: string[] = [];
    if (pwd.length < 12) errors.push('Au moins 12 caractères');
    if (!/[A-Z]/.test(pwd)) errors.push('Une majuscule');
    if (!/[a-z]/.test(pwd)) errors.push('Une minuscule');
    if (!/\d/.test(pwd)) errors.push('Un chiffre');
    if (!/[!@#$%^&*(),.?":{}|<>_\-+=[\]\\;'`~]/.test(pwd)) errors.push('Un caractère spécial');
    return errors;
  };

  const passwordErrors = validatePassword(password);
  const passwordsMatch = password === confirmPassword;
  const displayName = parseDisplayName(username);
  const address = canonicalEmail(email);

  const destination =
    linkInfo?.role === 'org_admin'
      ? linkInfo.organization?.name
      : (linkInfo?.site?.name ?? linkInfo?.organization?.name);
  const role = roleLabel(linkInfo?.role);
  const joined =
    linkInfo?.site && linkInfo.organization
      ? sitePath({ org: linkInfo.organization.slug, site: linkInfo.site.slug })
      : linkInfo?.organization
        ? orgPath(linkInfo.organization.slug)
        : LANDING_PATH;

  const join = async () => {
    setError('');
    setIsLoading(true);
    try {
      signIn(await userApi.acceptInvitation(token!));
      navigate(joined);
    } catch (err) {
      setError(getApiErrorMessage(err, "L'invitation n'a pas pu être acceptée."));
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!displayName || !address || passwordErrors.length > 0 || !passwordsMatch) {
      setError('Veuillez corriger les erreurs ci-dessus');
      return;
    }

    setIsLoading(true);
    try {
      const result = await authApi.activate(token!, {
        email: address,
        username: displayName,
        password,
      });

      setQrCode(result.mfa_setup.qr_code);
      setMfaSecret(result.mfa_setup.secret);
      setSetupToken(result.mfa_setup.setup_token);
      setStep('second-factor');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, "Erreur lors de l'activation"));
    } finally {
      setIsLoading(false);
    }
  };

  // No session yet: the setup token names the account to each step.
  const enrolment: SecondFactorEnrolment = {
    registerPasskey: async () => {
      const { options, challenge_token } = await authApi.passkeySetupBegin(setupToken);
      const credential = await startRegistration({
        optionsJSON: options as unknown as PublicKeyCredentialCreationOptionsJSON,
      });
      const user = await authApi.passkeySetupComplete(challenge_token, credential);
      signIn(user);
      navigate(LANDING_PATH);
    },
    beginTotp: async () => ({ qrCode, secret: mfaSecret }),
    confirmTotp: async (code) => {
      const user = await authApi.verifyMfaSetup(setupToken, code);
      signIn(user);
      navigate(LANDING_PATH);
    },
  };

  if (step === 'loading' || sessionLoading) {
    return <PageLoader />;
  }

  if (step === 'invalid') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-md text-center">
          <div className="rounded-lg border border-border bg-card p-8 shadow-lg">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
              <X className="h-8 w-8 text-destructive" />
            </div>
            <h2 className="mb-2 text-xl font-semibold text-foreground">Lien invalide</h2>
            <p className="text-muted-foreground">
              Ce lien est invalide, expiré ou a été révoqué. Demandez une nouvelle invitation à
              votre administrateur.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center text-center">
          <Logo className="h-20 w-auto" />
          <p className="mt-4 text-muted-foreground">
            {user
              ? 'Invitation'
              : linkInfo?.link_type === 'first_admin'
                ? 'Configuration du premier administrateur'
                : 'Création de votre compte'}
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-8 shadow-lg">
          {step === 'password' && user && (
            <div className="space-y-5">
              {destination && (
                <p className="rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
                  Vous rejoignez <strong>{destination}</strong> en tant{' '}
                  {/^[aeéiou]/i.test(role) ? 'qu’' : 'que '}
                  {role.toLowerCase()}, avec le compte <strong>{user.email}</strong>.
                </p>
              )}
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button onClick={join} disabled={isLoading} className="w-full">
                {isLoading ? 'Un instant…' : 'Rejoindre'}
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                Ce n'est pas votre compte ?{' '}
                <button
                  type="button"
                  onClick={() => logout()}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Se déconnecter
                </button>
              </p>
            </div>
          )}

          {step === 'password' && !user && (
            <form method="post" onSubmit={handlePasswordSubmit} className="space-y-5">
              {destination && (
                <p className="rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
                  Vous rejoignez <strong>{destination}</strong> en tant{' '}
                  {/^[aeéiou]/i.test(role) ? 'qu’' : 'que '}
                  <strong>{role}</strong>.
                </p>
              )}

              <div>
                <Label htmlFor="username">Prénom et nom</Label>
                <Input
                  id="username"
                  type="text"
                  autoComplete="name"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="mt-1"
                />
                {username && !displayName ? (
                  <p className="mt-1 text-sm text-destructive">{DISPLAY_NAME_RULE}</p>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Visible par les utilisateurs.
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="email">Adresse e-mail</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1"
                />
                {email && !address ? (
                  <p className="mt-1 text-sm text-destructive">{EMAIL_RULE}</p>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Elle servira à vous connecter. Modifiable plus tard depuis vos paramètres.
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="password">Mot de passe</Label>
                <PasswordInput
                  id="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="mt-1"
                />
                {password && passwordErrors.length > 0 && (
                  <div className="mt-2 text-sm">
                    <p className="mb-1 text-muted-foreground">Le mot de passe doit contenir :</p>
                    <ul className="space-y-1">
                      {passwordErrors.map((err, i) => (
                        <li key={i} className="flex items-center gap-1 text-destructive">
                          <span>✗</span> {err}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div>
                <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
                <PasswordInput
                  id="confirmPassword"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="mt-1"
                />
                {confirmPassword && !passwordsMatch && (
                  <p className="mt-1 text-sm text-destructive">
                    Les mots de passe ne correspondent pas
                  </p>
                )}
              </div>

              {error && (
                <div className="rounded bg-destructive/10 p-3 text-sm text-destructive">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                className="w-full"
                disabled={
                  isLoading ||
                  !displayName ||
                  !address ||
                  passwordErrors.length > 0 ||
                  !passwordsMatch
                }
              >
                {isLoading ? 'Création…' : 'Créer mon compte'}
              </Button>

              <p className="text-center text-sm text-muted-foreground">
                Vous avez déjà un compte Mariam ?{' '}
                <Link
                  to="/login"
                  state={{ next: `/activate#${token}` }}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Connectez-vous pour accepter
                </Link>
              </p>
            </form>
          )}

          {step === 'second-factor' && <SecondFactorSetup enrolment={enrolment} />}
        </div>
      </div>
    </div>
  );
}
