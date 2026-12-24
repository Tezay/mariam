import { createContext, useCallback, useContext, useState, useEffect, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { authApi } from '@/lib/api/auth';
import { hasSession, onSessionEnd } from '@/lib/api/session';
import { userApi, type Account } from '@/lib/api/user';
import { signalAcceptedPasskeys } from '@/lib/passkey-signals';
import { disableThisDevice } from '@/lib/account-push';

interface AuthContextType {
  user: Account | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** Why the account of a session that may still stand could not be read. */
  loadError: unknown;
  retryLoad: () => Promise<void>;
  signIn: (user: Account) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<Account | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);

  const loadAccount = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    if (hasSession()) {
      try {
        setUser(await userApi.get());
      } catch (error) {
        const signedOut = isAxiosError(error) && error.response?.status === 401;
        if (!signedOut) setLoadError(error);
      }
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const stop = onSessionEnd(() => setUser(null));
    void loadAccount();
    return stop;
  }, [loadAccount]);

  const refreshUser = async () => {
    const currentUser = await userApi.get();
    setUser(currentUser);
  };

  const logout = async () => {
    // A shared computer must not keep receiving the alerts of whoever signed out.
    await disableThisDevice();
    await authApi.logout();
    setUser(null);
  };

  const value = {
    user,
    isLoading,
    isAuthenticated: !!user,
    loadError,
    retryLoad: loadAccount,
    signIn: (account: Account) => {
      // What another account read here must not show under this one.
      queryClient.clear();
      setUser(account);
      setLoadError(null);
      void signalAcceptedPasskeys();
    },
    refreshUser,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
