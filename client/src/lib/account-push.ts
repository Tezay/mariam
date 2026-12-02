import { subscriptionId } from './api/push-subscriptions';
import { userApi } from './api/user';
import { browserSubscription, subscribeBrowser, subscriptionKeys } from './push';

// The dashboard's worker: the public pages' workers, under /<org>/, are the visitors'.
const DASHBOARD_SCOPE = '/';

/** This browser's device id for the account, if it subscribed. */
export async function thisDeviceId(): Promise<string | null> {
  const subscription = await browserSubscription(DASHBOARD_SCOPE);
  return subscription ? subscriptionId(subscription.endpoint) : null;
}

export async function enableThisDevice(): Promise<string> {
  const subscription = await subscribeBrowser(DASHBOARD_SCOPE);
  const device = await userApi.addPushDevice({
    endpoint: subscription.endpoint,
    keys: subscriptionKeys(subscription),
  });
  return device.id;
}

/** Never fails: once the browser unsubscribes, its endpoint is gone, and the
 * server drops the row at its next push. */
export async function disableThisDevice(): Promise<void> {
  const subscription = await browserSubscription(DASHBOARD_SCOPE);
  if (!subscription) return;
  await userApi.removePushDevice(await subscriptionId(subscription.endpoint)).catch(() => {});
  await subscription.unsubscribe().catch(() => false);
}
