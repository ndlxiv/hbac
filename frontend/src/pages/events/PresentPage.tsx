import { friendlyError, type LiveMessage, type PresentState } from '@hbac/contract';
import { ScanLine, X } from 'lucide-react';
import { eventWhen } from './events-list';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { vnClock } from '../../lib/format';
import { useAvatarOf, useEvent, usePresentEvent } from '../../services/queries';
import { Avatar } from '../../components/ui/Avatar';
import { POLL_MS, applyLive, mergeSnapshot, parseLive, reconnectDelay } from './present-live';

/**
 * A ping on the live channel this often; no pong within PONG_WAIT_MS means the
 * connection is dead (Wi-Fi dropped, laptop slept). The runtime answers pings
 * without waking the Durable Object, so they cost next to nothing.
 */
const PING_MS = 10_000;
const PONG_WAIT_MS = 5_000;

/** Whether the page is in full screen, kept in step with Esc and the browser's own controls. */
function useFullscreen(): [boolean, () => void] {
  const [on, setOn] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggle = () =>
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => undefined);
  return [on, toggle];
}

/**
 * Everyone checked in, newest on top: a new name slides in and pushes the rest
 * down, and the list goes back to the top so the projector always shows it.
 */
function LiveList({ list, live }: { list: PresentState['recent'] | null; live: boolean }) {
  const people = list ?? [];
  const avatarOf = useAvatarOf();
  const box = useRef<HTMLOListElement>(null);
  // Names seen on the previous refresh; only the others animate in (none on the first load).
  const seen = useRef<Set<string> | null>(null);
  const keyOf = (p: PresentState['recent'][number]) => p.memberId;
  const fresh = seen.current === null ? new Set<string>() : new Set(people.map(keyOf).filter((k) => !seen.current!.has(k)));
  useEffect(() => {
    // The first list that arrives is the baseline: nobody on it is "new".
    if (list === null) return;
    seen.current = new Set(people.map(keyOf));
    if (fresh.size) box.current?.scrollTo({ top: 0, behavior: 'smooth' });
  });

  return (
    <section className="flex min-h-0 flex-col gap-1 rounded-3xl border border-white/10 bg-white/[0.04] p-4 lg:h-full">
      <p className="flex items-center justify-between gap-3 px-2 pb-3 pt-1 font-bold">
        <span className="flex items-center gap-2">
          {/* Green: names arrive the moment they check in. Grey: the connection is being restored, the list still refreshes every 5 s. */}
          <span
            data-testid="live-dot"
            data-live={live}
            title={live ? 'Cập nhật tức thì' : 'Đang kết nối lại, danh sách vẫn cập nhật mỗi 5 giây'}
            className={`h-2 w-2 rounded-full ${live ? 'bg-emerald-400' : 'bg-white/30'}`}
          />
          Đã điểm danh
        </span>
        <span className="tabular-nums text-slate-400">{people.length}</span>
      </p>
      {people.length === 0 ? (
        <p className="px-5 pb-6 pt-2 text-white/40">Chưa có ai</p>
      ) : (
        <ol ref={box} aria-live="polite" className="max-h-[40vh] min-h-0 flex-1 space-y-1 overflow-y-auto lg:max-h-none" data-testid="present-list">
          {/* As drawn (Plan BF): face, name and Muộn on one line, the time at the right; the newest lit. */}
          {people.map((r, i) => (
            <li
              key={keyOf(r)}
              data-testid="present-recent"
              className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 ${fresh.has(keyOf(r)) ? 'toast-in bg-brand-400/15' : i === 0 ? 'bg-brand-400/15' : ''}`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={r.fullName} url={avatarOf(r.memberId)} className="h-9 w-9 shrink-0 text-sm" tint="bg-white/10 text-white" />
                <span className="min-w-0 text-base font-semibold leading-snug text-white">{r.fullName}</span>
                {r.late && <span className="shrink-0 rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-300">Muộn</span>}
              </span>
              <span className="shrink-0 tabular-nums text-slate-400">{vnClock(r.checkedInAt).slice(0, 5)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** A QR as SVG path, drawn here: the code never goes to an outside QR service. */
function Qr({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4},${r + 4}h1v1h-1z`;
    return { path: d, size: n + 8 };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Mã QR điểm danh" className="h-full w-full" shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#0a2540" />
    </svg>
  );
}

/**
 * The screen shown on the projector. While it is open it keeps the event's
 * code alive and shows who has checked in; closing it (the X, leaving the
 * page, closing the tab) ends the code at once.
 */
export function PresentPage() {
  const ref = useParams().eventId ?? '';
  const navigate = useNavigate();
  // The title, and the event's number the code is made with; the refresh below already brings the live numbers.
  const eventRead = useEvent(ref, false);
  const detail = eventRead.data;
  const id = detail?.event.id ?? 0;
  const present = usePresentEvent(id);
  const [state, setState] = useState<PresentState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fullscreen, toggleFullscreen] = useFullscreen();
  const presentRef = useRef(present);
  presentRef.current = present;

  useEffect(() => {
    if (detail?.event.publicId && ref !== detail.event.publicId) navigate(`/events/${detail.event.publicId}/present`, { replace: true });
  }, [detail?.event.publicId, navigate, ref]);

  const [live, setLive] = useState(false);

  // The screen heals by itself (Plan CK): until the event is read, a failed read says why and is tried again every
  // POLL_MS, as a failed refresh of the code is. Before UUIDs the loop started from the address and did this itself;
  // now it waits for the event's number, so a projector opened during a network blip would otherwise pulse forever.
  const loadFailed = !detail && eventRead.isError;
  const refetchEvent = eventRead.refetch;
  useEffect(() => {
    if (!loadFailed) return;
    const t = window.setTimeout(() => void refetchEvent(), POLL_MS);
    return () => window.clearTimeout(t);
  }, [loadFailed, refetchEvent, eventRead.errorUpdatedAt]);
  const shownError = error ?? (loadFailed ? friendlyError(eventRead.error) : null);

  useEffect(() => {
    if (!id) return;
    let stopped = false;
    let timer = 0;
    // The live channel (Plan T): check-ins are pushed here the moment they happen.
    let socket: WebSocket | null = null;
    let ticket: string | null = null;
    let attempt = 0;
    let ping = 0;
    let pongDue = 0;
    let isLive = false;
    // Pushed while a refresh is on its way: re-applied on top of its answer.
    let inFlight: LiveMessage[] | null = null;
    // One refresh at a time: one asked for during another runs right after it,
    // instead of starting a second that would clear the first one's buffer under it.
    let running = false;
    let again = false;

    const markLive = (on: boolean) => {
      isLive = on;
      setLive(on);
    };
    /**
     * Gives up on a connection at once: grey dot, the list polled again, a new
     * ticket fetched and the socket reopened (1, 2, 4, then every 5 s). Not
     * waiting for onclose, which never comes while the network is down.
     */
    const drop = (ws: WebSocket) => {
      if (socket !== ws) return;
      socket = null;
      window.clearInterval(ping);
      window.clearTimeout(pongDue);
      markLive(false);
      try {
        ws.close();
      } catch {
        // Already closing.
      }
      if (!stopped) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void refresh(), Math.min(POLL_MS, reconnectDelay(attempt++)));
      }
    };
    const connect = () => {
      if (stopped || socket || !ticket) return;
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live/events/${id}?ticket=${encodeURIComponent(ticket)}`);
      socket = ws;
      ws.onopen = () => {
        attempt = 0;
        markLive(true);
        ping = window.setInterval(() => {
          ws.send('ping');
          pongDue = window.setTimeout(() => drop(ws), PONG_WAIT_MS);
        }, PING_MS);
        // Whoever checked in between the last read and this socket opening: read once more, then only pushes.
        window.clearTimeout(timer);
        void refresh();
      };
      ws.onmessage = (e) => {
        if (e.data === 'pong') return window.clearTimeout(pongDue);
        const msg = parseLive(e.data);
        if (!msg) return;
        if (msg.type === 'refresh') {
          // The code changed (another screen closed): show the new one at once.
          window.clearTimeout(timer);
          return void refresh();
        }
        inFlight?.push(msg);
        setState((s) => (s ? applyLive(s, msg) : s));
      };
      ws.onclose = () => drop(ws);
    };

    /**
     * Reads the code, the whole list and a fresh ticket. Not a keep-alive: the
     * code lives until the screen is closed. Called on opening, when the socket
     * (re)opens and when the code changes; polled every 5 s only while there is
     * no live channel, so the list never freezes.
     */
    const refresh = async () => {
      if (running) {
        again = true;
        return;
      }
      running = true;
      const pushed: LiveMessage[] = [];
      inFlight = pushed;
      try {
        const s = await presentRef.current.mutateAsync(true);
        if (!stopped) {
          setState(mergeSnapshot(s, pushed));
          setError(null);
          ticket = s.liveTicket;
          // Switched off: close now and poll instead.
          if (!ticket && socket) drop(socket);
          else if (ticket && !socket) connect();
        }
      } catch (e) {
        if (!stopped) setError(friendlyError(e));
      } finally {
        inFlight = null;
        running = false;
        if (!stopped && (again || !isLive)) {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => void refresh(), again ? 0 : POLL_MS);
        }
        again = false;
      }
    };
    void refresh();
    // Closing the tab: tell the server now (a small request survives the unload).
    const onHide = () => presentRef.current.mutate(false);
    window.addEventListener('pagehide', onHide);

    // Keep the projector laptop awake while the QR is up.
    let lock: { release: () => Promise<void> } | null = null;
    const wake = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    wake?.request('screen').then((l) => (lock = l)).catch(() => undefined);

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.clearInterval(ping);
      window.clearTimeout(pongDue);
      socket?.close();
      window.removeEventListener('pagehide', onHide);
      presentRef.current.mutate(false);
      void lock?.release().catch(() => undefined);
    };
  }, [id]);

  const url = state?.code && detail?.event.publicId ? `${window.location.origin}/checkin/${detail.event.publicId}?c=${state.code}` : null;
  const event = detail?.event;
  const checkedIn = state?.checkedInCount ?? 0;
  const expected = state?.expectedCount;
  const progress = expected ? Math.min(100, Math.round((checkedIn / expected) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-[150] flex flex-col bg-navy-950 text-white" data-testid="present-screen">
      {/* As drawn (Plan BF): the club at the left, the size and closing in words at the right. */}
      <div className="flex items-center justify-between gap-2 px-6 py-5 lg:px-10">
        <span className="flex items-center gap-3">
          <img src="/logo/ava.webp" alt="" width={36} height={36} className="h-9 w-9 rounded-full" />
          <span className="font-bold text-slate-300">HBAC Hub</span>
        </span>
        <span className="flex items-center gap-2">
          <button
            onClick={toggleFullscreen}
            className="min-h-10 rounded-xl bg-white/[0.08] px-4 text-sm font-bold hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {fullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
          </button>
          <button
            onClick={() => navigate(`/events/${detail?.event.publicId ?? ref}`)}
            className="flex min-h-10 items-center gap-1.5 rounded-xl bg-white/[0.08] px-4 text-sm font-bold hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X size={16} aria-hidden /> Đóng trình chiếu
          </button>
        </span>
      </div>

      {/* QR left, the event in the middle, the live list on the right (stacked on small screens). */}
      <div className="grid min-h-0 flex-1 auto-rows-max content-start items-start gap-8 overflow-y-auto lg:auto-rows-auto lg:content-center lg:items-center px-6 pb-8 lg:grid-cols-[auto_minmax(0,1fr)_22rem] lg:gap-10 lg:overflow-hidden lg:px-10 2xl:grid-cols-[auto_minmax(0,1fr)_24rem] 2xl:gap-14 2xl:px-14">
        <div className="mx-auto aspect-square w-[min(78vw,60vh)] overflow-hidden rounded-3xl bg-white p-3 shadow-2xl lg:w-[min(30vw,66vh)]">
          {url ? <Qr text={url} /> : <div className="h-full w-full animate-pulse rounded-2xl bg-slate-200" />}
        </div>

        <div className="flex min-w-0 flex-col items-center gap-8 text-center lg:items-start lg:text-left">
          <div className="space-y-4">
            <p className="inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full bg-brand-400/15 px-3.5 text-sm font-semibold text-brand-300">
              <ScanLine size={15} aria-hidden /> Quét mã để điểm danh
            </p>
            <h1 className="text-balance break-words text-4xl font-extrabold leading-[1.1] tracking-tight lg:text-5xl 2xl:text-6xl">{event?.title ?? ''}</h1>
            {event && (
              <p className="flex flex-wrap gap-x-4 text-lg text-slate-400">{[eventWhen(event.startsAt), event.location].filter(Boolean).map((t, i) => <span key={i}>{t}</span>)}</p>
            )}
          </div>

          <div className="w-full max-w-sm" data-testid="present-count">
            <p className="flex items-baseline justify-center gap-2 lg:justify-start">
              <span className="text-7xl font-extrabold leading-none tabular-nums lg:text-8xl">{checkedIn}</span>
              <span className="text-3xl font-extrabold tabular-nums text-slate-500 lg:text-5xl">/ {expected ?? '…'}</span>
            </p>
            <p className="mt-2 text-lg text-slate-400">đã có mặt</p>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-brand-400 transition-[width] duration-700" style={{ width: `${progress}%` }} />
            </div>
          </div>

          {shownError && <p className="rounded-xl bg-rose-500/20 px-4 py-3 text-sm font-semibold text-rose-100" data-testid="present-error">{shownError}</p>}
        </div>

        <div className="min-h-0 lg:h-full lg:py-2">
          <LiveList list={state?.recent ?? null} live={live} />
        </div>
      </div>
    </div>
  );
}
