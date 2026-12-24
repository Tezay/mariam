import { useNavigate } from 'react-router';
import { SatisfactionView } from '@/features/analytics/SatisfactionView';
import { useOrgSites } from '@/features/analytics/hooks/useAnalyticsQueries';
import { Page } from '@/components/layout/Page';
import { useOrgPage } from '@/contexts/PlaceContext';

export function OrgSatisfactionPage() {
  const navigate = useNavigate();
  const orgPage = useOrgPage();
  const { data: orgSites } = useOrgSites();

  return (
    <Page>
      <SatisfactionView
        sites={orgSites ?? []}
        onSiteClick={(site) => navigate(orgPage(`/sites/${site}`))}
        onDishClick={(dish) => navigate(orgPage(`/catalog?q=${encodeURIComponent(dish.name)}`))}
      />
    </Page>
  );
}
