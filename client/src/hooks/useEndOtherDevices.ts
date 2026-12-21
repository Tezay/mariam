import { useStepUp } from '@/hooks/useStepUp';
import { getApiErrorMessage } from '@/lib/api/errors';
import { userApi } from '@/lib/api/user';
import { notify } from '@/lib/toast';

/** Signs every other device out, asking for a confirmation only when the session lacks one. */
export function useEndOtherDevices(): () => Promise<void> {
  const confirmIdentity = useStepUp();
  return async () => {
    if (!(await confirmIdentity({ description: 'Pour déconnecter vos autres appareils.' }))) {
      return;
    }
    try {
      await userApi.endOtherSessions();
      notify.success('Vos autres appareils sont déconnectés');
    } catch (err) {
      notify.error(getApiErrorMessage(err, "Vos autres appareils n'ont pas pu être déconnectés."));
    }
  };
}
