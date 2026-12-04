import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { PublicationsView } from '@/features/analytics/PublicationsView';
import { useOrgSites } from '@/features/analytics/hooks/useAnalyticsQueries';
import { Page } from '@/components/layout/Page';
import { useOrgPage } from '@/contexts/PlaceContext';

export function OrgPublicationsPage() {
  const navigate = useNavigate();
  const orgPage = useOrgPage();
  const { data: orgSites } = useOrgSites();

  const sites = useMemo(
    () => (orgSites ?? []).map((site) => ({ slug: site.slug, name: site.name })),
    [orgSites]
  );

  return (
    <Page>
      <PublicationsView sites={sites} onSiteClick={(site) => navigate(orgPage(`/sites/${site}`))} />
    </Page>
  );
}
