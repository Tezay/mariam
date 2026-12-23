import { useCallback, useMemo, useState, useEffect } from 'react';
import {
  invitationsApi,
  membersApi,
  type Invitation,
  type InvitationLink,
  type Member,
  type MembersScope,
} from '@/lib/api/members';
import { getApiErrorMessage } from '@/lib/api/errors';
import { EMAIL_RULE, canonicalEmail } from '@/lib/email-address';
import { notify } from '@/lib/toast';
import { useAuth } from '@/contexts/AuthContext';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { useOptionalSiteRef } from '@/contexts/SiteContext';
import { useOrgRef } from '@/hooks/useOrgRef';
import { ROLES, SITE_ROLES } from '@/lib/roles';
import { RoleBadge } from '@/components/dashboard/RoleBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type DataTableColumn } from '@/components/dashboard/DataTable';
import { useStepUp } from '@/hooks/useStepUp';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/dashboard/EmptyState';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  AlertTriangle,
  Ban,
  UserPlus,
  Eye,
  Trash2,
  RefreshCw,
  Copy,
  Check,
  X,
  Users as UsersIcon,
  MoreHorizontal,
  SlidersHorizontal,
  Mail,
  MailCheck,
  MailX,
  KeyRound,
  Link as LinkIcon,
  LogOut,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Page } from '@/components/layout/Page';
import { TeamIllustration } from '@/components/illustrations';
import { SUPPORT_EMAIL } from '@/lib/runtime-config';
import { parisToday } from '@/lib/date-utils';
import { lastActivity } from '@/lib/last-activity';

const INVITATION_CONFIRMATION = { description: 'Pour inviter un nouvel utilisateur.' };

function DeliveryIcon({ emailed }: { emailed: boolean }) {
  const Icon = emailed ? MailCheck : LinkIcon;
  const label = emailed ? 'Envoyée par e-mail' : 'Lien à transmettre vous-même';
  return (
    <span role="img" aria-label={label} title={label} className="shrink-0 text-muted-foreground">
      <Icon className="h-4 w-4" aria-hidden />
    </span>
  );
}

const expiryDate = (expiresAt: string) =>
  new Date(expiresAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

const SHARED_ACCOUNT =
  "Ce compte a aussi accès à des restaurants que vous ne gérez pas : vous pouvez le retirer d'ici, pas le suspendre.";

interface HandedLink {
  title: string;
  description: string;
  note: string;
  url: string;
}

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const confirmIdentity = useStepUp();
  const isOrgScope = useOptionalPlace()?.place.kind === 'org';
  const orgSlug = useOrgRef()?.org;
  const site = useOptionalSiteRef();
  const [siteOrg, siteSlug] = [site?.org, site?.site];
  const scope = useMemo<MembersScope | null>(() => {
    if (isOrgScope) return orgSlug ? { org: orgSlug } : null;
    return siteOrg && siteSlug ? { org: siteOrg, site: siteSlug } : null;
  }, [isOrgScope, orgSlug, siteOrg, siteSlug]);
  const [users, setUsers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [editingUser, setEditingUser] = useState<Member | null>(null);
  const [revokingInvitation, setRevokingInvitation] = useState<Invitation | null>(null);
  const [resettingPassword, setResettingPassword] = useState<Member | null>(null);
  const [handedLink, setHandedLink] = useState<HandedLink | null>(null);

  const loadData = useCallback(async () => {
    if (!scope) return;
    setIsLoading(true);
    try {
      const [usersData, invitationsData] = await Promise.all([
        membersApi.list(scope),
        invitationsApi.list(scope),
      ]);
      setUsers(usersData);
      setInvitations(invitationsData);
    } catch {
      notify.error('Erreur lors du chargement des utilisateurs');
    } finally {
      setIsLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openInvitation = async () => {
    if (await confirmIdentity(INVITATION_CONFIRMATION)) {
      setShowInviteModal(true);
    }
  };

  const handleDeleteUser = async (target: Member) => {
    const name = target.username || target.email;
    const confirmed = await confirmIdentity({
      title: isOrgScope ? `Retirer ${name} de la supervision` : `Retirer ${name} de ce restaurant`,
      description: `${
        isOrgScope
          ? 'Il ne supervise plus cette organisation.'
          : "Il n'a plus accès à ce restaurant."
      } Son compte est supprimé s'il n'a plus aucun autre accès. L'historique d'audit est conservé.`,
      confirmLabel: 'Retirer',
      tone: 'destructive',
    });
    if (!confirmed) return;
    try {
      await membersApi.remove(scope!, target.id);
      setUsers((previous) => previous.filter((u) => u.id !== target.id));
      notify.success(`Accès de ${target.email} retiré`);
    } catch (err) {
      notify.error(getApiErrorMessage(err, "Le retrait de l'accès a échoué"));
    }
  };

  const handleResetMfa = async (target: Member) => {
    const name = target.username || target.email;
    const confirmed = await confirmIdentity({
      title: `Réinitialiser la double authentification de ${name}`,
      description:
        "Son application d'authentification et ses passkeys seront supprimées, et ses appareils déconnectés. À sa prochaine connexion, ce compte devra en configurer de nouvelles avec son mot de passe.",
      confirmLabel: 'Réinitialiser',
      tone: 'destructive',
    });
    if (!confirmed) return;
    try {
      await membersApi.resetSecondFactors(scope!, target.id);
      notify.success(
        'Double authentification réinitialisée',
        `Prévenez ${name} : une nouvelle connexion est nécessaire.`
      );
    } catch (err) {
      notify.error(getApiErrorMessage(err, 'La réinitialisation a échoué'));
    }
  };

  const handleEndSessions = async (target: Member) => {
    const name = target.username || target.email;
    const confirmed = await confirmIdentity({
      title: `Déconnecter ${name} de tous ses appareils`,
      description:
        "Ce compte devra se reconnecter partout. Son accès n'est pas modifié, et il est prévenu par e-mail.",
      confirmLabel: 'Déconnecter',
      tone: 'destructive',
    });
    if (!confirmed) return;
    try {
      await membersApi.endSessions(scope!, target.id);
      notify.success(`${name} est déconnecté de tous ses appareils`);
    } catch (err) {
      notify.error(getApiErrorMessage(err, 'La déconnexion a échoué'));
    }
  };

  const handleSendPasswordReset = async () => {
    const target = resettingPassword;
    if (!target) return;
    if (!(await confirmIdentity({ description: 'Pour envoyer un lien de réinitialisation.' }))) {
      return;
    }
    try {
      const { reset_url } = await membersApi.sendPasswordReset(scope!, target.id);
      if (reset_url) {
        setHandedLink({
          title: 'Lien de réinitialisation',
          description: `L'e-mail n'a pas pu être envoyé. Transmettez ce lien à ${target.username || target.email} : il est valable 72 heures et ne sert qu'une fois.`,
          note: 'Son second facteur lui sera demandé pour choisir son mot de passe.',
          url: reset_url,
        });
      } else {
        notify.success(`Lien envoyé à ${target.email}`, 'Il est valable 72 heures.');
      }
    } catch (err) {
      notify.error(getApiErrorMessage(err, "L'envoi du lien a échoué"));
    }
  };

  const copyHandedLink = () => {
    if (!handedLink) return;
    navigator.clipboard.writeText(handedLink.url);
    notify.success('Lien copié');
  };

  const handleRenewInvitation = async (invitation: Invitation) => {
    const last = invitation.emailed
      ? `Le lien envoyé par e-mail à ${invitation.email}`
      : 'Le lien déjà créé';
    const confirmed = await confirmIdentity({
      title: 'Créer un nouveau lien',
      description: `${last} cessera de fonctionner. Vous transmettrez le nouveau vous-même.`,
      confirmLabel: 'Créer le lien',
      tone: 'destructive',
    });
    if (!confirmed) return;
    try {
      const renewed = await invitationsApi.renew(scope!, invitation.id);
      setInvitations((previous) => previous.map((inv) => (inv.id === renewed.id ? renewed : inv)));
      setHandedLink({
        title: "Nouveau lien d'invitation",
        description: `Envoyez-le à ${renewed.email ?? 'la personne concernée'}. Il est valable 72 heures, ne sert qu'une fois, et ne sera plus affiché.`,
        note: "Toute personne qui possède ce lien peut créer le compte : ne le transmettez qu'à elle.",
        url: renewed.invite_url,
      });
    } catch (err) {
      notify.error(getApiErrorMessage(err, "Le lien n'a pas pu être créé"));
    }
  };

  const handleRevokeInvitation = async () => {
    if (!revokingInvitation) return;
    try {
      await invitationsApi.revoke(scope!, revokingInvitation.id);
      setInvitations((previous) => previous.filter((inv) => inv.id !== revokingInvitation.id));
      notify.success('Invitation révoquée', 'Son lien ne fonctionne plus.');
    } catch (err) {
      notify.error(getApiErrorMessage(err, 'La révocation a échoué'));
    } finally {
      setRevokingInvitation(null);
    }
  };

  // A supervisor manages its peers only: site accounts belong to their site.
  const canManage = useCallback(
    (target: Member) => (isOrgScope ? target.role === 'org_admin' : target.role !== 'org_admin'),
    [isOrgScope]
  );

  const supervisors = useMemo(() => users.filter((u) => u.role === 'org_admin'), [users]);
  const siteUsers = useMemo(() => users.filter((u) => u.role !== 'org_admin'), [users]);

  const columns = useMemo<DataTableColumn<Member>[]>(() => {
    const base: DataTableColumn<Member>[] = [
      {
        key: 'name',
        header: 'Utilisateur',
        render: (user) => (
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
              {(user.username || user.email).charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{user.username || user.email}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>
        ),
        sortValue: (user) => user.username || user.email,
      },
      {
        key: 'role',
        header: 'Rôle',
        render: (user) => <RoleBadge role={user.role} />,
        sortValue: (user) => user.role,
      },
    ];

    if (isOrgScope) {
      base.push({
        key: 'site',
        header: 'Sites',
        render: (user) => (
          <span className="text-muted-foreground">
            {user.sites.map((s) => s.name).join(', ') || '—'}
          </span>
        ),
        sortValue: (user) => user.sites.map((s) => s.name).join(', '),
      });
    }

    base.push(
      {
        key: 'status',
        header: 'Statut',
        render: (user) =>
          user.is_active ? (
            <span className="text-xs text-muted-foreground">Actif</span>
          ) : (
            <span className="whitespace-nowrap rounded-full bg-yellow-500/10 px-2 py-1 text-xs font-medium text-yellow-600 dark:text-yellow-400">
              Inactif
            </span>
          ),
        sortValue: (user) => (user.is_active ? 1 : 0),
      },
      {
        key: 'activity',
        header: 'Dernière activité',
        render: (user) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {lastActivity(user.last_active_on, parisToday())}
          </span>
        ),
        sortValue: (user) => user.last_active_on ?? '',
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        className: 'w-[56px]',
        render: (user) =>
          canManage(user) ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Actions du compte">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onClick={() => setEditingUser(user)} className="gap-2">
                  <SlidersHorizontal className="h-4 w-4" />
                  Rôle et accès
                </DropdownMenuItem>
                {user.id !== currentUser?.id && (
                  <>
                    <DropdownMenuItem onClick={() => handleResetMfa(user)} className="gap-2">
                      <RefreshCw className="h-4 w-4" />
                      Réinitialiser la double authentification
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setResettingPassword(user)} className="gap-2">
                      <KeyRound className="h-4 w-4" />
                      Envoyer un lien de réinitialisation
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleEndSessions(user)} className="gap-2">
                      <LogOut className="h-4 w-4" />
                      Déconnecter de tous ses appareils
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => handleDeleteUser(user)}
                      className="gap-2 text-destructive focus:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                      {isOrgScope ? 'Retirer de la supervision' : 'Retirer de ce restaurant'}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null,
      }
    );

    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOrgScope, users, canManage, currentUser?.id]);

  const supervisorColumns = useMemo(
    () => columns.filter((column) => column.key !== 'site'),
    [columns]
  );

  return (
    <Page
      description={
        !isOrgScope &&
        'Invitez votre équipe\u00a0: un même compte peut travailler sur plusieurs restaurants.'
      }
      action={
        <Button onClick={openInvitation} className="gap-2">
          <UserPlus className="h-4 w-4" />
          Inviter quelqu'un
        </Button>
      }
    >
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-4 w-40" />
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-12 rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {isOrgScope && (
            <section className="space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Supervision ({supervisors.length})
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Ces comptes suivent tous les sites et n'en modifient aucun.
                </p>
              </div>
              <DataTable
                rows={supervisors}
                columns={supervisorColumns}
                rowKey={(user) => user.id}
                defaultSortKey="name"
                defaultAscending
                minWidthClassName="min-w-[520px]"
                emptyState={
                  <EmptyState
                    icon={Eye}
                    title="Aucun superviseur"
                    description="Invitez un collègue pour partager le suivi de vos sites."
                  />
                }
              />
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">
              {isOrgScope
                ? `Comptes des sites (${siteUsers.length})`
                : `Comptes actifs (${siteUsers.length})`}
            </h2>
            <DataTable
              rows={siteUsers}
              columns={columns}
              rowKey={(user) => user.id}
              defaultSortKey="name"
              defaultAscending
              emptyState={
                <EmptyState
                  icon={UsersIcon}
                  title="Aucun compte"
                  description="Invitez un premier compte pour donner accès au tableau de bord."
                />
              }
            />
          </section>

          {!isOrgScope && siteUsers.length <= 1 && invitations.length === 0 && (
            <EmptyState
              illustration={<TeamIllustration />}
              title="Vous êtes seul dans l'équipe"
              description="Invitez un collègue pour partager la préparation des menus."
              action={<Button onClick={openInvitation}>Inviter quelqu'un</Button>}
            />
          )}

          {SUPPORT_EMAIL && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Mail className="h-3.5 w-3.5 shrink-0" />
              Un changement d'accès particulier ? Écrivez-nous à{' '}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-medium text-foreground hover:underline"
              >
                {SUPPORT_EMAIL}
              </a>
            </p>
          )}

          {invitations.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <LinkIcon className="h-5 w-5" />
                  Invitations en attente ({invitations.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-border">
                  {invitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <DeliveryIcon emailed={inv.emailed} />
                          <p className="truncate font-medium text-foreground">
                            {inv.email ?? 'Invitation sans adresse'}
                          </p>
                          <RoleBadge role={inv.role} className="shrink-0" />
                        </div>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          {inv.created_by_name
                            ? `Créée par ${inv.created_by_name} · expire le `
                            : 'Expire le '}
                          {expiryDate(inv.expires_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRenewInvitation(inv)}
                          className="flex-1 gap-2 sm:flex-none"
                        >
                          <RefreshCw className="h-4 w-4" />
                          Nouveau lien
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setRevokingInvitation(inv)}
                          className="flex-1 gap-2 text-destructive hover:text-destructive sm:flex-none"
                        >
                          <Ban className="h-4 w-4" />
                          Révoquer
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <AlertDialog
        open={Boolean(revokingInvitation)}
        onOpenChange={(open) => !open && setRevokingInvitation(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Révoquer cette invitation ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le lien cessera de fonctionner immédiatement. Vous pourrez en créer un nouveau.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRevokeInvitation}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Révoquer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(resettingPassword)}
        onOpenChange={(open) => !open && setResettingPassword(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Réinitialiser le mot de passe de{' '}
              {resettingPassword?.username || resettingPassword?.email} ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Un lien pour choisir un nouveau mot de passe sera envoyé à {resettingPassword?.email}.
              Il est valable 72 heures et ne sert qu'une fois. Son mot de passe actuel reste valable
              d'ici là.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleSendPasswordReset}>Envoyer le lien</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(handedLink)} onOpenChange={(open) => !open && setHandedLink(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{handedLink?.title}</AlertDialogTitle>
            <AlertDialogDescription>{handedLink?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="break-all rounded-lg bg-muted p-3 text-sm text-foreground">
            {handedLink?.url}
          </div>
          <p className="text-sm text-muted-foreground">{handedLink?.note}</p>
          <AlertDialogFooter>
            <AlertDialogCancel>Fermer</AlertDialogCancel>
            <Button onClick={copyHandedLink} className="gap-2">
              <Copy className="h-4 w-4" />
              Copier le lien
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {showInviteModal && scope && (
        <InviteModal
          scope={scope}
          isOrgScope={isOrgScope}
          onClose={() => setShowInviteModal(false)}
          onSuccess={() => {
            setShowInviteModal(false);
            loadData();
          }}
        />
      )}

      {editingUser && scope && (
        <EditUserModal
          scope={scope}
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onSuccess={() => {
            setEditingUser(null);
            loadData();
          }}
        />
      )}
    </Page>
  );
}

function InviteModal({
  scope,
  onClose,
  onSuccess,
  isOrgScope,
}: {
  scope: MembersScope;
  onClose: () => void;
  onSuccess: () => void;
  isOrgScope: boolean;
}) {
  const confirmIdentity = useStepUp();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<(typeof SITE_ROLES)[number]>('editor');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<InvitationLink | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const byEmail = Boolean(email.trim());
  const submitLabel = byEmail ? "Envoyer l'invitation" : 'Créer un lien';
  const busyLabel = byEmail ? 'Envoi...' : 'Création...';
  const close = result ? onSuccess : onClose;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const suggested = email.trim() ? canonicalEmail(email) : undefined;
    if (suggested === null) {
      setError(EMAIL_RULE);
      return;
    }

    // The confirmation asked on opening may have lapsed while the form was filled.
    if (!(await confirmIdentity(INVITATION_CONFIRMATION))) return;

    setIsLoading(true);
    try {
      setResult(
        await invitationsApi.create(
          scope,
          isOrgScope ? { email: suggested } : { role, email: suggested }
        )
      );
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erreur lors de la création'));
    } finally {
      setIsLoading(false);
    }
  };

  const copyLink = () => {
    if (!result) return;
    navigator.clipboard.writeText(result.invite_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/50" onClick={close} />
      <div className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">
            {isOrgScope ? 'Inviter un superviseur' : 'Inviter un utilisateur'}
          </h2>
          <button onClick={close} className="text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {result ? (
          <div className="space-y-4">
            {result.email && !result.emailed ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-amber-800 dark:text-amber-300">
                <p className="flex items-center gap-2 font-medium">
                  <MailX className="h-4 w-4 shrink-0" />
                  L'e-mail n'a pas pu être envoyé
                </p>
                <p className="mt-1 text-sm">
                  L'invitation existe quand même : copiez ce lien et envoyez-le vous-même à{' '}
                  {result.email}. Il est valable 72 h et ne fonctionne qu'une fois.
                </p>
              </div>
            ) : (
              <div className="rounded-lg bg-green-500/10 p-4 text-green-600 dark:text-green-400">
                <p className="font-medium">
                  {result.emailed ? 'Invitation envoyée' : 'Invitation créée'}
                </p>
                <p className="mt-1 text-sm">
                  {result.emailed ? (
                    <>
                      Un e-mail est parti à {result.email}. Le lien ci-dessous reste valable 72 h et
                      ne fonctionne qu'une fois, si vous préférez le transmettre vous-même.
                    </>
                  ) : (
                    <>
                      Envoyez ce lien à la personne concernée. Il est valable 72 h et ne fonctionne
                      qu'une fois.
                    </>
                  )}
                </p>
              </div>
            )}
            <div className="break-all rounded-lg bg-muted p-3 text-sm text-foreground">
              {result.invite_url}
            </div>
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Toute personne qui possède ce lien peut créer le compte : ne le transmettez qu'à elle.
              Copiez-le maintenant, il ne sera plus affiché.
            </p>
            <div className="flex gap-2">
              <Button onClick={copyLink} className="flex-1 gap-2">
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copié
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copier le lien
                  </>
                )}
              </Button>
              <Button variant="outline" onClick={onSuccess}>
                Fermer
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">Adresse e-mail (facultatif)</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Avec une adresse, l'invitation y est envoyée par e-mail. Sans adresse, vous obtenez
                un lien à transmettre vous-même.
              </p>
            </div>

            {isOrgScope ? (
              <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium text-foreground">Superviseur</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Ce compte suivra tous les sites de votre organisation, sans pouvoir en modifier
                    le contenu. Pour un accès à un site précis, contactez son administrateur.
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <Label>Rôle</Label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {SITE_ROLES.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setRole(key)}
                      className={`rounded-lg border p-3 text-left transition-all ${
                        role === key
                          ? 'border-primary ring-2 ring-primary/20'
                          : 'border-border hover:border-muted-foreground'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {(() => {
                          const Icon = ROLES[key].icon;
                          return <Icon className="h-4 w-4 text-muted-foreground" />;
                        })()}
                        <span className="text-sm font-medium text-foreground">
                          {ROLES[key].label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{ROLES[key].description}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && <div className="text-sm text-destructive">{error}</div>}

            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={isLoading} className="flex-1">
                {isLoading ? busyLabel : submitLabel}
              </Button>
              <Button type="button" variant="outline" onClick={onClose}>
                Annuler
              </Button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}

function EditUserModal({
  scope,
  user,
  onClose,
  onSuccess,
}: {
  scope: MembersScope;
  user: Member;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [role, setRole] = useState(user.role);
  const [isActive, setIsActive] = useState(user.is_active);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      await membersApi.update(
        scope,
        user.id,
        user.role === 'org_admin' ? { is_active: isActive } : { role, is_active: isActive }
      );
      onSuccess();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erreur lors de la modification'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/50" onClick={onClose} />
      <div className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">
            Rôle et accès — {user.username || user.email}
          </h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {user.role === 'org_admin' ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-3">
              <RoleBadge role={user.role} />
              <span className="text-xs text-muted-foreground">
                Le rôle d'un superviseur n'est pas modifiable.
              </span>
            </div>
          ) : (
            <div>
              <Label>Niveau d'accès</Label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {SITE_ROLES.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRole(key)}
                    className={`rounded-lg border p-3 text-center transition-all ${
                      role === key
                        ? 'border-primary ring-2 ring-primary/20'
                        : 'border-border hover:border-muted-foreground'
                    }`}
                  >
                    <RoleBadge role={key} />
                    <p className="mt-1.5 text-[0.6875rem] leading-tight text-muted-foreground">
                      {ROLES[key].description}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium text-foreground">Connexion autorisée</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {user.shared
                  ? SHARED_ACCOUNT
                  : 'Un compte suspendu conserve ses données mais ne peut plus se connecter.'}
              </p>
            </div>
            <Switch
              id="isActive"
              checked={isActive}
              onCheckedChange={setIsActive}
              disabled={user.shared}
            />
          </div>

          {error && <div className="text-sm text-destructive">{error}</div>}

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={isLoading} className="flex-1">
              {isLoading ? 'Enregistrement...' : 'Enregistrer'}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
          </div>
        </form>
      </div>
    </>
  );
}
