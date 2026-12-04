/**
 * Site-level statistics. Renders the same analytics views as the supervision
 * dashboard; the API scopes them to the caller's own site, so nothing here
 * needs to know whether the organization has one site or thirty.
 */
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { AnalyticsTabs, type AnalyticsTab } from '@/features/analytics/ui/AnalyticsTabs';
import { PublicationsView } from '@/features/analytics/PublicationsView';
import { SatisfactionView } from '@/features/analytics/SatisfactionView';
import { TrafficView } from '@/features/analytics/TrafficView';
import { TourHost } from '@/features/tour/TourHost';
import { useSitePage } from '@/contexts/SiteContext';
import { Page } from '@/components/layout/Page';

export function StatsPage() {
  const navigate = useNavigate();
  const sitePage = useSitePage();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<AnalyticsTab>(
    params.get('tab') === 'avis' ? 'satisfaction' : 'traffic'
  );

  return (
    <Page>
      <AnalyticsTabs value={tab} onChange={setTab} />

      {tab === 'traffic' && <TrafficView />}
      {tab === 'satisfaction' && (
        <SatisfactionView
          onDishClick={(dish) => navigate(sitePage(`/catalogue/${dish.dish_id}`))}
        />
      )}
      {tab === 'publications' && <PublicationsView />}

      <TourHost tour="stats" enabled={tab === 'traffic'} />
    </Page>
  );
}
