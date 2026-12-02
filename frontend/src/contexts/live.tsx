import type { LiveNotification } from '@hbac/contract';
import { useQueryClient, type Query } from '@tanstack/react-query';
import { Bell, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { getApi } from '../api';
import { useLiveSocket } from '../hooks/use-live-socket';
import { MONEY_KEYS, billStale, popsUp, staleAfter, topicStale, type StaleKey } from '../lib/live-notify';
import { qk } from '../services/keys';
import { setTasksLive, useTaskLiveHandlers } from '../services/queries';
import { useAuth } from './auth';

/** A pop-up stays this long unless the pointer rests on it. */
const SHOW_MS = 7000;
/** At most this many at once; older ones leave first. */
const MAX_SHOWN = 4;

type Popup = LiveNotification & { id: number };

/**
 * The member's live channel for the whole signed-in app (Plan AM): one socket,
 * opened here in the app shell. Board changes go to the task cache (the board
 * shows them wherever it is on screen); a notification written for this member
 * pops up top right, and the bell, the counts and whatever it concerns are read
 * again at once instead of at the next poll. While the channel is up, the
 * polls that stood in for it slow down (setTasksLive).
 */
export function LiveChannel({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const qc = useQueryClient();
  const tasks = useTaskLiveHandlers();
  const [popups, setPopups] = useState<Popup[]>([]);
  const nextId = useRef(0);

  // When the current connection attempt began (Plan AU 1). For the first connection of a page it is the page's own start
  // (Plan DL 7): what the screen read while the channel was still being set up is as new as the channel would make it, and
  // reading it again only repeated the counts, three requests to /approvals/counts on every load.
  const since = useRef(typeof performance === 'undefined' ? Date.now() : Math.round(performance.timeOrigin));
  const firstConnection = useRef(true);
  /**
   * Once the channel is up, what was read before this connection began is read
   * again: it may have missed something. What was read since (the first screen's
   * own reads, usually) is not, which used to fetch the counts twice on every load.
   * A drop reads nothing: nothing new can be known at that moment, and the
   * reconnect, seconds later, reads what was missed.
   */
  const refresh = useCallback(() => {
    const before = (q: Query) => q.state.dataUpdatedAt < since.current;
    void qc.invalidateQueries({ queryKey: qk.tasks, predicate: before }, { cancelRefetch: false });
    void qc.invalidateQueries({ queryKey: qk.pendingCounts, predicate: before }, { cancelRefetch: false });
    void qc.invalidateQueries({ queryKey: qk.notifications, predicate: before });
    for (const key of ['home-projects', 'home-activity', 'calendar']) {
      void qc.invalidateQueries({ queryKey: ['me', key], predicate: before });
    }
    // The money too (Plan BM): a phone that slept with Cá nhân open missed the bills made meanwhile.
    for (const k of MONEY_KEYS) void qc.invalidateQueries({ queryKey: k.key, predicate: before }, { cancelRefetch: false });
  }, [qc]);
  const stale = useCallback((keys: readonly StaleKey[]) => {
    // A bill's signal and its notification arrive together: the second joins the read the first
    // started instead of cancelling it and starting another.
    for (const k of keys) void qc.invalidateQueries({ queryKey: k.key, exact: k.exact }, { cancelRefetch: false });
  }, [qc]);

  // Back on the tab after a while (Plan BM): the money on screen is read again, whatever became of
  // the socket meanwhile (a phone's can die without a word). Only queries on screen send a request.
  useEffect(() => {
    if (!token) return;
    let hiddenAt = 0;
    const onVisible = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 30_000) {
        stale(MONEY_KEYS);
        void qc.invalidateQueries({ queryKey: qk.pendingCounts });
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [token, qc, stale]);

  const live = useLiveSocket(Boolean(token), {
    ticket: async () => {
      if (!firstConnection.current) since.current = Date.now();
      firstConnection.current = false;
      return (await getApi().getLiveTicket()).ticket;
    },
    message: (m) => {
      if (m.kind === 'bill') return stale(billStale(m));
      if (m.kind === 'stale') return stale(topicStale(m));
      if (m.kind !== 'notification') {
        stale([{ key: ['me', 'home-projects'] }, { key: ['me', 'home-activity'] }, { key: ['me', 'calendar'] }]);
        return tasks.message(m);
      }
      if (popsUp(m.notificationKind)) setPopups((list) => [...list, { ...m, id: nextId.current++ }].slice(-MAX_SHOWN));
      void qc.invalidateQueries({ queryKey: qk.pendingCounts });
      void qc.invalidateQueries({ queryKey: qk.notifications });
      stale(staleAfter(m.notificationKind).map((key) => ({ key })));
    },
    down: () => {},
    up: refresh,
  });
  useEffect(() => setTasksLive(live), [live]);
  useEffect(() => () => setTasksLive(false), []);

  const dismiss = useCallback((id: number) => setPopups((list) => list.filter((p) => p.id !== id)), []);

  return (
    <>
      {children}
      {/* Top right on a computer; under the header, full width, on a phone. */}
      <div aria-live="polite" className="pointer-events-none fixed left-3 right-3 top-16 z-[140] flex flex-col items-end gap-2 sm:left-auto sm:right-4 sm:top-4 sm:w-[22rem]">
        {popups.map((p) => (
          <LivePopup key={p.id} popup={p} onClose={() => dismiss(p.id)} />
        ))}
      </div>
    </>
  );
}

function LivePopup({ popup, onClose }: { popup: Popup; onClose: () => void }) {
  const navigate = useNavigate();
  const timer = useRef(0);
  const start = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(onClose, SHOW_MS);
  }, [onClose]);
  useEffect(() => {
    start();
    return () => window.clearTimeout(timer.current);
  }, [start]);

  const open = () => {
    onClose();
    if (popup.link) navigate(popup.link);
  };

  return (
    <div
      role="status"
      data-testid="live-popup"
      // Held while the pointer rests on it or the keyboard is in it, so it never vanishes under either (WCAG 2.2.1, Plan CF).
      onPointerEnter={() => window.clearTimeout(timer.current)}
      onPointerLeave={(e) => !e.currentTarget.contains(document.activeElement) && start()}
      onFocus={() => window.clearTimeout(timer.current)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && !e.currentTarget.matches(':hover') && start()}
      className="toast-in pointer-events-auto flex w-full gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-navy-600 dark:bg-navy-800"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
        <Bell size={16} />
      </span>
      <button type="button" onClick={open} className="min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400">
        <span className="block text-sm font-bold leading-snug text-slate-800 dark:text-slate-100">{popup.title}</span>
        {popup.body && <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500 dark:text-slate-400">{popup.body}</span>}
      </button>
      <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="-m-1 self-start rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-slate-400 dark:hover:bg-navy-700 dark:focus-visible:ring-brand-400">
        <X size={14} />
      </button>
    </div>
  );
}
