import { useNavigate, useSearchParams } from 'react-router';
import { AnalyticsTabs, type AnalyticsTab } from '@/features/analytics/ui/AnalyticsTabs';
import { PublicationsView } from '@/features/analytics/PublicationsView';
import { SatisfactionView } from '@/features/analytics/SatisfactionView';
import { TrafficView } from '@/features/analytics/TrafficView';
import { TourHost } from '@/features/tour/TourHost';
import { useSitePage } from '@/contexts/SiteContext';
import { Page } from '@/components/layout/Page';

/** The names of the tabs in the address; traffic, the first one, has none. */
const TABS: Record<string, AnalyticsTab> = { avis: 'satisfaction', publications: 'publications' };

export function StatsPage() {
  const navigate = useNavigate();
  const sitePage = useSitePage();
  const [params, setParams] = useSearchParams();
  const tab = TABS[params.get('tab') ?? ''] ?? 'traffic';
  const setTab = (next: AnalyticsTab) => {
    const name = Object.keys(TABS).find((key) => TABS[key] === next);
    setParams(
      (current) => {
        if (name) current.set('tab', name);
        else current.delete('tab');
        return current;
      },
      { replace: true }
    );
  };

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
