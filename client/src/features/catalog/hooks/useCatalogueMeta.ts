import { useQuery } from '@tanstack/react-query';
import type { SiteRef } from '@/lib/api/client';
import { categoriesApi } from '@/lib/api/categories';
import { publicApi } from '@/lib/api/public';

/** The site's categories and the labels a dish can carry; nothing without a site. */
export function useCatalogueMeta(site: SiteRef | null) {
  return useQuery({
    queryKey: ['catalogue-meta', site],
    queryFn: async () => {
      const [categories, taxonomy] = await Promise.all([
        categoriesApi.list(site!),
        publicApi.getTaxonomy(),
      ]);
      return {
        categories,
        allTags: taxonomy.dietary_tag_categories.flatMap((group) => group.tags),
        allCerts: taxonomy.certification_categories.flatMap((group) => group.certifications),
      };
    },
    staleTime: 5 * 60_000,
    enabled: site !== null,
  }).data;
}
