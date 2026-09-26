import { friendlyError, type PresentState } from '@hbac/contract';
import { Maximize2, Users, X } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { vnClock, wallTime } from '../../lib/format';
import { useEvent, usePresentEvent } from '../../services/queries';

/** How often the screen tells the server it is still open (the code dies 30 s after the last one). */
const KEEPALIVE_MS = 5000;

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
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Mã QR check-in" className="h-full w-full" shapeRendering="crispEdges">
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
  const id = Number(useParams().eventId);
  const navigate = useNavigate();
  // The title only; the keep-alive below already brings the live numbers.
  const { data: detail } = useEvent(id, false);
  const present = usePresentEvent(id);
  const [state, setState] = useState<PresentState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const presentRef = useRef(present);
  presentRef.current = present;

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      try {
        const s = await presentRef.current.mutateAsync(true);
        if (!stopped) {
          setState(s);
          setError(null);
        }
      } catch (e) {
        if (!stopped) setError(friendlyError(e));
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), KEEPALIVE_MS);
    // Closing the tab: tell the server now (a small request survives the unload).
    const onHide = () => presentRef.current.mutate(false);
    window.addEventListener('pagehide', onHide);

    // Keep the projector laptop awake while the QR is up.
    let lock: { release: () => Promise<void> } | null = null;
    const wake = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    wake?.request('screen').then((l) => (lock = l)).catch(() => undefined);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('pagehide', onHide);
      presentRef.current.mutate(false);
      void lock?.release().catch(() => undefined);
    };
  }, [id]);

  const url = state?.code ? `${window.location.origin}/checkin/${id}?c=${state.code}` : null;
  const event = detail?.event;

  return (
    <div className="fixed inset-0 z-[150] flex flex-col bg-gradient-to-br from-navy-950 via-navy-900 to-brand-900 text-white" data-testid="present-screen">
      <div className="flex items-center justify-end gap-2 p-4">
        <button
          onClick={() => void document.documentElement.requestFullscreen?.().catch(() => undefined)}
          aria-label="Toàn màn hình"
          className="rounded-xl p-2.5 text-white/60 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <Maximize2 size={20} />
        </button>
        <button
          onClick={() => navigate(`/events/${id}`)}
          className="flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-bold hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <X size={16} /> Đóng trình chiếu
        </button>
      </div>

      <div className="grid flex-1 items-center gap-8 overflow-y-auto px-6 pb-10 lg:grid-cols-[auto_1fr] lg:gap-16 lg:px-16">
        <div className="mx-auto aspect-square w-[min(78vw,60vh)] overflow-hidden rounded-3xl bg-white p-3 shadow-2xl lg:w-[min(44vw,74vh)]">
          {url ? <Qr text={url} /> : <div className="h-full w-full animate-pulse rounded-2xl bg-slate-200" />}
        </div>

        <div className="space-y-6 text-center lg:text-left">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-brand-300">Quét mã để check-in</p>
            <h1 className="mt-2 text-balance text-3xl font-extrabold leading-tight lg:text-5xl">{event?.title ?? ''}</h1>
            {event && (
              <p className="mt-2 text-base text-brand-100/80 lg:text-lg">
                {wallTime(event.startsAt)}
                {event.location && ` · ${event.location}`}
              </p>
            )}
          </div>

          <div className="inline-flex items-center gap-4 rounded-2xl bg-white/5 px-6 py-4 ring-1 ring-white/10" data-testid="present-count">
            <Users size={28} className="text-brand-300" />
            <span className="text-5xl font-extrabold tabular-nums">{state?.checkedInCount ?? 0}</span>
            <span className="text-2xl font-bold tabular-nums text-white/50">/ {state?.expectedCount ?? '…'}</span>
          </div>

          {error && <p className="rounded-xl bg-rose-500/20 px-4 py-3 text-sm font-semibold text-rose-100">{error}</p>}

          <ul className="space-y-2" aria-live="polite">
            {state?.recent.map((r) => (
              <li key={`${r.fullName}-${r.checkedInAt}`} className="flex items-center justify-center gap-3 text-lg lg:justify-start" data-testid="present-recent">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="font-semibold">{r.fullName}</span>
                <span className="text-sm tabular-nums text-white/50">{vnClock(r.checkedInAt).slice(0, 5)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
