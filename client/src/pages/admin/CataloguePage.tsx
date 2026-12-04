import { CatalogView } from '@/features/catalog/CatalogView';
import { Page } from '@/components/layout/Page';

export function CataloguePage() {
  return (
    <Page>
      <CatalogView scope="site" />
    </Page>
  );
}
