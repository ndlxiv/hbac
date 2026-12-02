import { ACTIONS, errorCodeOf, type AppData, type Me } from '@hbac/contract';
import { CancelledError, MutationCache, QueryCache, QueryClient, isCancelledError } from '@tanstack/react-query';
import type { Transport } from '../api/transport';
import { qk } from '../services/keys';
import { reportSessionLost, resetSessionLost, sessionLostCode, type SessionLostCode } from './session-lost';
import { forgetTasks } from './task-store';

export const AUTH_STORAGE_KEY = 'hbac-auth';

/** undefined means storage is unavailable in this tab. */
function readToken(): string | null | undefined {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    try {
      const token: unknown = JSON.parse(raw)?.token;
      return typeof token === 'string' && token ? token : null;
    } catch {
      return null;
    }
  } catch {
    return undefined;
  }
}

function persistToken(token: string | null) {
  try {
    if (token) localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ token }));
    else localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // The session can still be used from memory in this tab.
  }
}

function scrubLegacyAppData() {
  try {
    sessionStorage.removeItem('hbac-appdata');
  } catch {
    // Storage may be disabled.
  }
}

function accessOf(member: Me) {
  return JSON.stringify([
    member.memberId, member.active, member.status, member.teamId,
    member.roles.map((role) => role.id).sort(),
    [...member.permissions].sort(),
  ]);
}

interface Session {
  token: string | null;
  member: Me | null;
  client: QueryClient;
  revision: number;
  notice?: SessionLostCode;
}

/** A cache and component lifetime belongs to one authenticated access context. */
export class AuthSession {
  private current: Session;
  private storageToken: string | null | undefined = readToken();
  private readonly listeners = new Set<() => void>();

  constructor() {
    scrubLegacyAppData();
    // Rewrite older {token, member} records even when booting a public route.
    if (this.storageToken !== undefined) persistToken(this.storageToken);
    this.current = this.newSession(this.storageToken ?? null, null, 0);
  }

  getSnapshot = () => this.current;
  getToken = () => this.current.token;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private newSession(token: string | null, member: Me | null, revision: number, notice?: SessionLostCode): Session {
    const onError = (e: unknown) => {
      if (this.current.client !== client || !this.matchesStorage() || !this.current.token) return;
      if (!reportSessionLost(e) && errorCodeOf(e) === 'AUTH_FORBIDDEN') {
        void client.invalidateQueries({ queryKey: qk.me }, { cancelRefetch: false });
      }
    };
    const client = new QueryClient({
      queryCache: new QueryCache({ onError: (e, query) => {
        if (query.queryKey[0] === 'public') return;
        if (query.queryKey[0] === qk.me[0] && query.queryKey[1] === qk.me[1] && errorCodeOf(e) === 'AUTH_FORBIDDEN') return;
        onError(e);
      } }),
      mutationCache: new MutationCache({ onError }),
      defaultOptions: {
        queries: {
          refetchOnWindowFocus: false,
          retry: (count, e) => count < 1 && !isCancelledError(e) && !sessionLostCode(e) &&
            ![403, 429].includes((e as { status?: number } | null)?.status ?? 0),
          staleTime: 30_000,
        },
      },
    });
    if (member) client.setQueryData(qk.me, member);
    return { token, member, client, revision, notice };
  }

  private publish(next: Session) {
    this.current = next;
    this.listeners.forEach((listener) => listener());
  }

  private replace(token: string | null, member: Me | null, appData?: AppData | null, notice?: SessionLostCode) {
    const previous = this.current;
    const next = this.newSession(token, member, previous.revision + 1, notice);
    if (appData) next.client.setQueryData(qk.appData, appData);
    // Published news can keep its existing freshness across a session change.
    for (const query of previous.client.getQueryCache().findAll({ queryKey: ['public'] })) {
      if (query.state.data !== undefined) {
        next.client.setQueryData(query.queryKey, query.state.data, { updatedAt: query.state.dataUpdatedAt });
      }
    }
    previous.client.clear();
    resetSessionLost();
    scrubLegacyAppData();
    this.publish(next);
  }

  private matchesStorage() {
    const token = readToken();
    return token === undefined || token === this.storageToken;
  }

  private persist(token: string | null) {
    persistToken(token);
    this.storageToken = readToken();
  }

  synchronize = () => {
    const token = readToken();
    if (token === undefined || token === this.storageToken) return;
    this.storageToken = token;
    // Read the latest record instead of replaying queued storage events.
    if (token !== this.current.token) this.replace(token, null);
  };

  login(from: QueryClient, token: string, member: Me, appData?: AppData | null) {
    if (from !== this.current.client || !this.matchesStorage()) return;
    forgetTasks(member.memberId);
    this.persist(token);
    this.replace(token, member, appData);
  }

  logout(from: QueryClient, notice?: SessionLostCode) {
    if (from !== this.current.client) return;
    if (!this.matchesStorage()) return this.synchronize();
    forgetTasks();
    this.persist(null);
    this.replace(null, null, null, notice);
  }

  setMember(from: QueryClient, member: Me) {
    if (from !== this.current.client || !this.current.token || !this.matchesStorage()) return;
    const previous = this.current.member;
    if (previous && accessOf(previous) !== accessOf(member)) {
      forgetTasks();
      this.replace(this.current.token, member);
    } else if (JSON.stringify(previous) !== JSON.stringify(member)) {
      this.publish({ ...this.current, member });
    }
  }

  setToken(from: QueryClient, token: string) {
    if (!token || from !== this.current.client || !this.current.token || !this.matchesStorage()) return;
    this.persist(token);
    this.publish({ ...this.current, token });
  }

  /** Discard late successes and errors before they can reach an old screen or callback. */
  protect(transport: Transport): Transport {
    return {
      name: transport.name,
      call: async (action, args) => {
        if (action === 'listPublishedPosts' || action === 'getPublishedPost') return transport.call(action, args);
        const { client, token } = this.current;
        const assertCurrent = () => {
          if (client !== this.current.client || token !== this.current.token || !this.matchesStorage()) {
            throw new CancelledError({ silent: true });
          }
        };
        assertCurrent();
        try {
          const result = await transport.call(action, args);
          assertCurrent();
          return result;
        } catch (e) {
          assertCurrent();
          if (ACTIONS[action].auth !== 'public' && token) reportSessionLost(e);
          throw e;
        }
      },
    };
  }
}
