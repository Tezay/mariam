import { CatalogView } from '@/features/catalog/CatalogView';
import { Page } from '@/components/layout/Page';

export function OrgCatalogPage() {
  return (
    <Page>
      <CatalogView scope="org" />
    </Page>
  );
}
