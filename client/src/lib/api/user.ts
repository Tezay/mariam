import { api } from './client';
import type { components } from './schema.gen';
import { forgetConfirmation } from './session';

type Schemas = components['schemas'];

export type Account = Schemas['Account'];
export type Role = Schemas['Member']['role'];
export type UiPreferences = Required<Schemas['UiPreferences']>;
export type NotifPreferences = Required<Schemas['NotificationPreferences']>;
export type Alert = Schemas['Alert'];
export type Passkey = Schemas['Passkey'];
export type PushDevice = Schemas['PushDevice'];
export type ConnectedDevice = Schemas['ConnectedDevice'];
export type PasskeyList = Schemas['PasskeyList'];
export type TotpEnrolment = Schemas['TotpEnrolment'];
export type WebAuthnOptions = Schemas['WebAuthnOptions'];

export const userApi = {
  get: async (): Promise<Account> => (await api.get('/user')).data,
  acceptInvitation: async (token: string): Promise<Account> =>
    (await api.post('/user/invitations', { token })).data,

  /** A new address leaves the session unconfirmed. */
  update: async (changes: { username?: string; email?: string }): Promise<Account> => {
    const account = (await api.patch('/user', changes)).data;
    if (changes.email) forgetConfirmation();
    return account;
  },

  getUiPreferences: async (): Promise<UiPreferences> =>
    (await api.get('/user/ui-preferences')).data,

  updateUiPreferences: async (changes: Partial<UiPreferences>): Promise<UiPreferences> =>
    (await api.patch('/user/ui-preferences', changes)).data,

  getNotifPreferences: async (): Promise<NotifPreferences> =>
    (await api.get('/user/notification-preferences')).data,

  updateNotifPreferences: async (changes: Partial<NotifPreferences>): Promise<NotifPreferences> =>
    (await api.patch('/user/notification-preferences', changes)).data,

  listAlerts: async (): Promise<Alert[]> => (await api.get('/user/alerts')).data.items,

  markAlertsSeen: async (keys: string[]): Promise<void> => {
    await api.post('/user/alerts/seen', { keys });
  },

  listPushDevices: async (): Promise<PushDevice[]> =>
    (await api.get('/user/push-devices')).data.items,

  addPushDevice: async (subscription: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  }): Promise<PushDevice> => (await api.post('/user/push-devices', subscription)).data,

  removePushDevice: async (id: string): Promise<void> => {
    await api.delete(`/user/push-devices/${id}`);
  },

  listSessions: async (): Promise<ConnectedDevice[]> =>
    (await api.get('/user/sessions')).data.items,

  /** Another browser's; this one signs out with `authApi.logout`. */
  endSession: async (id: string): Promise<void> => {
    await api.delete(`/user/sessions/${id}`);
  },

  endOtherSessions: async (): Promise<void> => {
    await api.post('/user/sessions/end-others');
  },

  listPasskeys: async (): Promise<PasskeyList> => (await api.get('/user/passkeys')).data,

  passkeyOptions: async (thisDevice = false): Promise<WebAuthnOptions> =>
    (await api.post('/user/passkeys/options', { this_device: thisDevice })).data,

  createPasskey: async (
    challengeToken: string,
    credential: unknown,
    deviceName?: string
  ): Promise<Passkey> =>
    (
      await api.post('/user/passkeys', {
        challenge_token: challengeToken,
        credential,
        device_name: deviceName,
      })
    ).data,

  renamePasskey: async (id: number, deviceName: string): Promise<Passkey> =>
    (await api.patch(`/user/passkeys/${id}`, { device_name: deviceName })).data,

  deletePasskey: async (id: number): Promise<void> => {
    await api.delete(`/user/passkeys/${id}`);
  },

  /** Nothing is stored until `putTotp` checks a first code. */
  enrolTotp: async (): Promise<TotpEnrolment> => (await api.post('/user/totp/enrolment')).data,

  putTotp: async (enrolmentToken: string, code: string): Promise<Account> =>
    (await api.put('/user/totp', { enrolment_token: enrolmentToken, code })).data,

  /** Refused by the server unless a passkey remains. */
  deleteTotp: async (): Promise<void> => {
    await api.delete('/user/totp');
  },

  /** Ends every session, this one included. `code` when the account has TOTP. */
  changePassword: async (currentPassword: string, newPassword: string, code?: string) => {
    await api.put('/user/password', {
      current_password: currentPassword,
      new_password: newPassword,
      code,
    });
  },

  /** For an account that proves itself with a passkey rather than a code. */
  passwordOptions: async (currentPassword: string): Promise<WebAuthnOptions> =>
    (await api.post('/user/password/options', { current_password: currentPassword })).data,

  changePasswordWithPasskey: async (
    newPassword: string,
    challengeToken: string,
    credential: unknown
  ) => {
    await api.put('/user/password', {
      new_password: newPassword,
      challenge_token: challengeToken,
      credential,
    });
  },
};
