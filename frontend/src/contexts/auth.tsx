import { ERROR_MESSAGES, type AppData, type Me, type Permission } from '@hbac/contract';
import { QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { AUTH_STORAGE_KEY, type AuthSession } from '../lib/auth-session';
import { onSessionLost, type SessionLostCode } from '../lib/session-lost';
import { ConfirmProvider } from './confirm';
import { ToastProvider, useToast } from './toast';

export interface AuthValue {
  token: string | null;
  member: Me | null;
  /**
   * Whether to SHOW something that needs this permission. Convenience only:
   * the server checks every call on its own. Fails closed, including for a
   * profile stored before roles existed, which has no permission list.
   */
  can: (permission: Permission) => boolean;
  /** Holds the built-in administrator role. For labels, never for access. */
  isAdministrator: boolean;
  /** Left the club: can settle old bills, cannot start new ones. The server enforces it too. */
  isAlumni: boolean;
  login: (token: string, member: Me, appData?: AppData | null) => void;
  logout: () => void;
  setMember: (member: Me) => void;
  /**
   * Rotate only the session token. The server re-issues one after a password
   * change (which revokes the old token version), so the current session
   * survives; the profile is unchanged.
   */
  setToken: (token: string) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

function SessionNotice({ code }: { code: SessionLostCode | undefined }) {
  const toast = useToast();
  useEffect(() => {
    if (code) toast.error(ERROR_MESSAGES[code]);
  }, [code, toast]);
  return null;
}

export function AuthProvider({ session, children }: { session: AuthSession; children: ReactNode }) {
  const { token, member, client, revision, notice } = useSyncExternalStore(session.subscribe, session.getSnapshot);

  useEffect(() => {
    const storageChanged = (event: StorageEvent) => {
      if (event.key === AUTH_STORAGE_KEY || event.key === null) session.synchronize();
    };
    window.addEventListener('storage', storageChanged);
    window.addEventListener('pageshow', session.synchronize);
    document.addEventListener('visibilitychange', session.synchronize);
    session.synchronize();
    const unsubscribe = onSessionLost((code) => {
      const current = session.getSnapshot();
      if (current.token) session.logout(current.client, code);
    });
    return () => {
      unsubscribe();
      window.removeEventListener('storage', storageChanged);
      window.removeEventListener('pageshow', session.synchronize);
      document.removeEventListener('visibilitychange', session.synchronize);
    };
  }, [session]);

  const value = useMemo<AuthValue>(() => ({
    token,
    member,
    can: (permission) => Boolean(member?.permissions.includes(permission)),
    isAdministrator: Boolean(member?.roles.some((role) => role.isSystem)),
    isAlumni: member?.status === 'alumni',
    login: (next, profile, appData) => session.login(client, next, profile, appData),
    logout: () => session.logout(client),
    setMember: (profile) => session.setMember(client, profile),
    setToken: (next) => session.setToken(client, next),
  }), [session, client, token, member]);

  return (
    <AuthContext.Provider value={value}>
      <QueryClientProvider key={revision} client={client}>
        <ToastProvider>
          <SessionNotice code={notice} />
          <ConfirmProvider>{children}</ConfirmProvider>
        </ToastProvider>
      </QueryClientProvider>
    </AuthContext.Provider>
  );
}
