import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { useOptionalPlace } from '@/contexts/PlaceContext';
import { LANDING_PATH, placePath } from '@/lib/dashboard-routes';
import { cn } from '@/lib/utils';

/** Inside a place, the error takes the content area and leads back to its home. */
export function ErrorPage({
  illustration,
  title,
  text,
  code,
}: {
  illustration: ReactNode;
  title: string;
  text: string;
  code: number;
}) {
  const place = useOptionalPlace()?.place;
  // Inside a place, the top bar already holds the page's h1.
  const Heading = place ? 'h2' : 'h1';
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center px-4 py-12 text-center',
        place ? 'min-h-[60vh]' : 'min-h-screen bg-background'
      )}
    >
      {!place && (
        <Link to={LANDING_PATH} className="mb-10">
          <Logo className="h-12 w-auto" />
        </Link>
      )}
      {illustration}
      <Heading className="mt-4 text-xl font-semibold text-foreground">{title}</Heading>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{text}</p>
      <Button asChild className="mt-6">
        <Link to={place ? placePath(place) : LANDING_PATH}>Retour au tableau de bord</Link>
      </Button>
      <p className="mt-8 text-xs text-muted-foreground/60">Erreur {code}</p>
    </div>
  );
}
