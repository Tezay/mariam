import { useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { SIDEBAR_SCREEN } from '@/components/layout/Sidebar';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { needsSecuritySetup } from '@/hooks/useSecurityOnboarding';
import { useUiPreferences, useUpdateUiPreferences } from '@/hooks/useUiPreferences';
import { TOUR_FLAGS, type TourName } from './steps';

export function useTour(tour: TourName, enabled: boolean) {
  const { user } = useAuth();
  // Such an account is on its way to the enrolment page, which would leave the tour pointing at nothing.
  const active = enabled && !needsSecuritySetup(user);
  const mobile = !useMediaQuery(SIDEBAR_SCREEN);
  const { data: prefs } = useUiPreferences(active);
  const update = useUpdateUiPreferences();

  const flag = TOUR_FLAGS[tour];
  const finish = useCallback(() => {
    update.mutate({ [flag]: true });
  }, [flag, update]);

  return {
    running: active && prefs !== undefined && !prefs[flag],
    mobile,
    finish,
  };
}
