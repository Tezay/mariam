import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { auditApi, type AuditLog, type AuditScope } from '@/lib/api/audit';
import { getApiErrorMessage, getErrorType, getProblemCode } from '@/lib/api/errors';
import { formatParisDate } from '@/lib/date-utils';
import { normalize } from '@/lib/fuzzy';
import { notify } from '@/lib/toast';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { useOptionalSiteRef } from '@/contexts/SiteContext';
import { useOrgSites } from '@/features/analytics/hooks/useAnalyticsQueries';
import { useOrgRef } from '@/hooks/useOrgRef';
import { useStepUp } from '@/hooks/useStepUp';
import { ACCOUNT_PATH } from '@/lib/dashboard-routes';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Shield, Download, ChevronLeft, ChevronRight, AlertTriangle, Search } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { InlineError } from '@/components/InlineError';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/dashboard/EmptyState';
import { Page } from '@/components/layout/Page';

const PER_PAGE = 50;

const ACTION_LABELS: Record<string, string> = {
  login: 'Connexion',
  login_failed: 'Échec connexion',
  logout: 'Déconnexion',
  session_end: 'Appareil déconnecté',
  sessions_end: 'Appareils déconnectés',
  mfa_setup: 'Config. A2F',
  mfa_disabled: 'Désactivation A2F',
  user_create: 'Création utilisateur',
  user_update: 'Modif. utilisateur',
  user_delete: 'Suppr. utilisateur',
  member_join: 'Accès accepté',
  member_remove: "Retrait d'un accès",
  menu_create: 'Création menu',
  menu_update: 'Modif. menu',
  menu_publish: 'Publication menu',
  event_create: 'Création actualité',
  event_update: 'Modif. actualité',
  event_delete: 'Suppr. actualité',
  event_image_upload: 'Upload photo actualité',
  event_image_delete: 'Suppr. photo actualité',
  closure_create: 'Création fermeture',
  closure_update: 'Modif. fermeture',
  closure_delete: 'Suppr. fermeture',
  category_create: 'Création catégorie',
  category_update: 'Modif. catégorie',
  category_delete: 'Suppr. catégorie',
  csv_import: 'Import de menus',
  catalog_import: 'Import de plats',
  activation_link_create: 'Création lien activation',
  activation_link_renew: 'Nouveau lien activation',
  activation_link_revoke: 'Révocation lien activation',
  account_activate: 'Activation compte',
  audit_logs_access: 'Accès logs',
  audit_logs_export: 'Export logs',
  settings_update: 'Modif. paramètres',
  calendar_settings_update: 'Modif. jours fériés et vacances',
  password_change: 'Changement mot de passe',
  email_change: 'Changement adresse e-mail',
  password_reset_request: 'Demande réinit. mot de passe',
  password_reset: 'Réinit. mot de passe',
  passkey_registered: 'Enregistrement passkey',
  passkey_setup: 'Activation passkey (compte)',
  passkey_renamed: 'Renommage passkey',
  passkey_deleted: 'Suppr. passkey',
  dish_create: 'Création plat',
  dish_update: 'Modif. plat',
  dish_delete: 'Suppr. plat',
  dish_image_upload: 'Upload image plat',
  dish_image_delete: 'Suppr. image plat',
  site_media_upload: 'Upload image page publique',
  site_media_update: 'Modif. photo page publique',
  site_media_delete: 'Suppr. image page publique',
  egalim_declaration_update: 'Déclaration EGalim',
  egalim_declaration_delete: 'Suppr. déclaration EGalim',
  org_create: 'Création organisation',
  site_create: 'Création site',
  site_enable: 'Réactivation site',
  site_disable: 'Désactivation site',
  site_delete: 'Suppression site',
  subscription_create: 'Création période abonnement',
  subscription_update: 'Modif. période abonnement',
  subscription_delete: 'Suppr. période abonnement',
};

const getActionBadgeVariant = (
  action: string
): 'default' | 'secondary' | 'destructive' | 'outline' => {
  if (action.includes('delete') || action.includes('failed')) return 'destructive';
  if (action.includes('login') || action.includes('logout')) return 'outline';
  if (action.includes('create')) return 'default';
  return 'secondary';
};

export function AuditLogsPage() {
  const confirmIdentity = useStepUp();
  const navigate = useNavigate();

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [siteFilter, setSiteFilter] = useState('');
  const isOrgScope = useOptionalPlace()?.place.kind === 'org';
  const orgSlug = useOrgRef()?.org;
  const site = useOptionalSiteRef();
  const [siteOrg, siteSlug] = [site?.org, site?.site];
  const scope = useMemo<AuditScope | null>(() => {
    if (isOrgScope) return orgSlug ? { org: orgSlug } : null;
    return siteOrg && siteSlug ? { org: siteOrg, site: siteSlug } : null;
  }, [isOrgScope, orgSlug, siteOrg, siteSlug]);
  const { data: sites = [] } = useOrgSites(isOrgScope);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedDetails, setSelectedDetails] = useState<Record<string, unknown> | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [actionFilter, setActionFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const loadLogs = async () => {
    if (!scope) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await auditApi.list(scope, {
        page,
        per_page: PER_PAGE,
        action: actionFilter || undefined,
        site: siteFilter || undefined,
      });

      setLogs(response.items);
      setTotal(response.total_count);
      setTotalPages(Math.max(1, Math.ceil(response.total_count / PER_PAGE)));
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, page, actionFilter, siteFilter]);

  const handleExport = async () => {
    const confirmed = await confirmIdentity({
      title: "Exporter le journal d'activité",
      description:
        'Le fichier contient les adresses e-mail et les adresses IP des comptes. Confirmez votre identité pour le télécharger.',
      confirmLabel: 'Exporter',
    });
    if (!confirmed) return;

    setIsExporting(true);
    try {
      if (!scope) return;
      await auditApi.export(scope, {
        action: actionFilter || undefined,
        site: siteFilter || undefined,
      });
    } catch (err) {
      notify.error(getApiErrorMessage(err, "Erreur lors de l'export CSV"));
    } finally {
      setIsExporting(false);
    }
  };

  const filteredLogs = logs.filter((log) =>
    normalize(
      `${log.user_email ?? ''} ${ACTION_LABELS[log.action] ?? log.action} ${log.ip_address ?? ''}`
    ).includes(normalize(searchTerm))
  );

  if (getProblemCode(error) === 'second_factor_required') {
    return (
      <Page width="reading">
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardHeader>
            <div className="flex items-center gap-3">
              <Shield className="h-8 w-8 text-amber-600 dark:text-amber-400" />
              <div>
                <CardTitle className="text-amber-900 dark:text-amber-300">
                  Authentification à deux facteurs requise
                </CardTitle>
                <CardDescription className="text-amber-700 dark:text-amber-400">
                  L'accès au journal d'activité demande l'activation de l'A2F, pour des raisons de
                  sécurité.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-amber-800 dark:text-amber-300">
              Le journal d'activité contient des informations sensibles (adresses IP, actions des
              comptes, etc.). Pour y accéder, activez d'abord l'authentification à deux facteurs sur
              votre compte.
            </p>
            <Button onClick={() => navigate(ACCOUNT_PATH)} className="gap-2">
              <Shield className="h-4 w-4" />
              Configurer l'A2F
            </Button>
          </CardContent>
        </Card>
      </Page>
    );
  }

  return (
    <Page
      description={!isOrgScope && 'Les actions sensibles et les événements de sécurité du site.'}
      action={
        <Button onClick={handleExport} disabled={isExporting} variant="outline" className="gap-2">
          <Download className="h-4 w-4" />
          {isExporting ? 'Export…' : 'Exporter'}
        </Button>
      }
    >
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-4 md:flex-row">
            <div className="flex-1">
              <Label htmlFor="search">Rechercher</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 transform text-muted-foreground" />
                <Input
                  id="search"
                  placeholder="Adresse e-mail, action, IP…"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            {isOrgScope && sites.length > 1 && (
              <div className="md:w-56">
                <Label htmlFor="site-filter">Filtrer par site</Label>
                <select
                  id="site-filter"
                  value={siteFilter}
                  onChange={(e) => {
                    setSiteFilter(e.target.value);
                    setPage(1);
                  }}
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-base text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
                >
                  <option value="">Tous les sites</option>
                  {sites.map((option) => (
                    <option key={option.slug} value={option.slug}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="md:w-64">
              <Label htmlFor="action-filter">Filtrer par action</Label>
              <select
                id="action-filter"
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-base text-foreground md:text-sm"
              >
                <option value="">Toutes les actions</option>
                {Object.entries(ACTION_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-11 rounded-lg" />
          ))}
        </div>
      ) : error ? (
        <InlineError type={getErrorType(error)} onRetry={loadLogs} />
      ) : logs.length === 0 ? (
        <EmptyState icon={AlertTriangle} title="Aucune action enregistrée" />
      ) : (
        <>
          {filteredLogs.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Aucun résultat sur cette page"
              description="La recherche porte sur les actions affichées. Changez de page, ou filtrez par action."
            />
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[180px]">Date</TableHead>
                    <TableHead>Utilisateur</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Cible</TableHead>
                    <TableHead>IP</TableHead>
                    <TableHead className="w-[100px]">Détails</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatParisDate(log.created_at, {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </TableCell>
                      <TableCell className="font-medium">
                        {log.user_email || (
                          <span className="italic text-muted-foreground">Système</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getActionBadgeVariant(log.action)}>
                          {ACTION_LABELS[log.action] || log.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {log.target_type ? (
                          <span>
                            {log.target_type}:{log.target_id}
                          </span>
                        ) : (
                          <span className="text-muted-foreground/50">—</span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-sm text-muted-foreground">
                        {log.ip_address || <span className="text-muted-foreground/50">—</span>}
                      </TableCell>
                      <TableCell>
                        {log.details && (
                          <button
                            className="text-xs text-primary hover:underline"
                            onClick={() => setSelectedDetails(log.details)}
                          >
                            Voir
                          </button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {total} action{total > 1 ? 's' : ''} au total
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="gap-1"
              >
                <ChevronLeft className="h-4 w-4" /> Précédent
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="gap-1"
              >
                Suivant <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog
        open={selectedDetails !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedDetails(null);
        }}
      >
        <DialogContent className="flex max-h-[80vh] max-w-lg flex-col">
          <DialogHeader>
            <DialogTitle>Détails de l'action</DialogTitle>
            <DialogDescription className="sr-only">Les valeurs enregistrées.</DialogDescription>
          </DialogHeader>
          <pre className="flex-1 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs text-foreground">
            {JSON.stringify(selectedDetails, null, 2)}
          </pre>
        </DialogContent>
      </Dialog>
    </Page>
  );
}
