import { Suspense, lazy } from 'react';
import { useTour } from './useTour';
import type { TourName } from './steps';

// Kept out of the main chunk: only a user who actually takes the tour loads it.
const ProductTour = lazy(() => import('./ProductTour'));

export function TourHost({
  tour,
  enabled,
  withGuide = false,
}: {
  tour: TourName;
  enabled: boolean;
  withGuide?: boolean;
}) {
  const { running, mobile, finish } = useTour(tour, enabled);

  if (!running) return null;

  return (
    <Suspense fallback={null}>
      <ProductTour tour={tour} context={{ mobile, withGuide }} onFinish={finish} />
    </Suspense>
  );
}
