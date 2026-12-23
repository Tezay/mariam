import type { LoaderFunctionArgs } from 'react-router';
import { publicOrigin } from '@/lib/api/public.server';
import { nowInstant } from '@/lib/date-utils';
import { supportEmail } from '@/lib/runtime-config.server';
import { securityTxt } from '@/pages/public/seo/security-txt';

export function loader({ request }: LoaderFunctionArgs) {
  const email = supportEmail();
  if (!email) return new Response(null, { status: 404 });
  return new Response(securityTxt(email, publicOrigin(request), nowInstant()), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
