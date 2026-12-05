import { Outlet } from 'react-router';
import { PwaInstallProvider } from '@/contexts/PwaInstallContext';
import { PublicError } from './PublicError';
import { PublicQueryProvider } from './PublicQueryProvider';
import { revalidateOnNewPath } from './revalidate';
import { loadTenant, tenantContext } from './tenant.server';
import type { Route } from './+types/tenant-layout';

export const middleware: Route.MiddlewareFunction[] = [loadTenant];

export function loader({ context }: Route.LoaderArgs) {
  return context.get(tenantContext);
}

export const shouldRevalidate = revalidateOnNewPath;

export default function TenantLayout() {
  return (
    <PublicQueryProvider>
      <PwaInstallProvider>
        <Outlet />
      </PwaInstallProvider>
    </PublicQueryProvider>
  );
}

export function ErrorBoundary({ error, params }: Route.ErrorBoundaryProps) {
  return <PublicError error={error} org={params.org} />;
}
