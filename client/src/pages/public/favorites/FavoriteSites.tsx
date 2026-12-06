import { SiteRow } from '../search/SiteTile';
import { useFavoriteSites } from './use-favorite-sites';

/** « Mes restaurants »; nothing before the first. */
export function FavoriteSites({ showOrg }: { showOrg: boolean }) {
  const sites = useFavoriteSites();
  if (sites.length === 0) return null;
  return <SiteRow title="Mes restaurants" sites={sites} showOrg={showOrg} />;
}
