import { BadgeCheck } from 'lucide-react';
import { EmptyState } from '@/components/dashboard/EmptyState';
import { Skeleton } from '@/components/ui/skeleton';
import { Page } from '@/components/layout/Page';
import { useAuth } from '@/contexts/AuthContext';
import { useSiteRef } from '@/contexts/SiteContext';
import {
  DocumentsCard,
  IncludedFeatures,
  PastPeriods,
  SubscriptionReferences,
  SupportCard,
} from '@/features/subscription/SubscriptionDetails';
import { SubscriptionOverview } from '@/features/subscription/SubscriptionOverview';
import { references, supportText } from '@/features/subscription/subscription-view';
import { useSiteSubscription } from '@/features/subscription/useSubscription';

const DESCRIPTION = 'La période en cours, son renouvellement et ses références.';

export function SubscriptionPage() {
  const site = useSiteRef();
  const { user } = useAuth();
  const { data: subscription, isPending, isError } = useSiteSubscription(site);
  const own = user?.sites.find((s) => s.slug === site.site && s.organization.slug === site.org);
  const siteName = own?.name ?? site.site;
  const organization = own?.organization.name ?? site.org;

  if (isPending) {
    return (
      <Page description={DESCRIPTION}>
        <Skeleton className="h-40 rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </Page>
    );
  }
  if (isError || subscription.state === 'none') {
    return (
      <Page description={DESCRIPTION}>
        <EmptyState
          icon={BadgeCheck}
          title={isError ? "L'abonnement n'a pas pu être chargé" : 'Aucun abonnement enregistré'}
          description={
            isError
              ? 'Réessayez dans un instant.'
              : "Aucune période d'abonnement n'est enregistrée pour ce site."
          }
        />
      </Page>
    );
  }

  const context = {
    organization,
    site: siteName,
    path: `${site.org}/${site.site}`,
  };
  const text = supportText(subscription, context);

  return (
    <Page description={DESCRIPTION}>
      <SubscriptionOverview subscription={subscription} siteName={siteName} supportText={text} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6 lg:order-last">
          <SubscriptionReferences rows={references(subscription, context)} supportText={text} />
          <DocumentsCard />
        </div>
        <div className="space-y-6">
          <IncludedFeatures />
          <SupportCard supportText={text} siteName={siteName} organization={organization} />
          <PastPeriods periods={subscription.past} />
        </div>
      </div>
    </Page>
  );
}
