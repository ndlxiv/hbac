import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMediaQuery } from '../../hooks/use-media-query';
import { DOLPHIN_PATH, DOLPHIN_TILT } from '../../public/dolphins/shape';
import { publicPaths } from '../../routes/paths';

const POSTER = '/motion/login-loop.jpg';
const TILT_DEG = (DOLPHIN_TILT * 180) / Math.PI;

function Footer({ className }: { className: string }) {
  return (
    <p className={`flex gap-5 text-xs ${className}`}>
      <span>© {new Date().getFullYear()} HBAC</span>
      <Link to={publicPaths.home} className="-my-2 py-2 underline-offset-2 hover:underline">
        Về trang chủ
      </Link>
    </p>
  );
}

const MOTION_KEY = 'hbac-login-motion';

/** The viewer's own choice to play or stop the loop, kept on this device; null when they never chose. */
function storedChoice(): boolean | null {
  try {
    const v = localStorage.getItem(MOTION_KEY);
    return v === 'on' ? true : v === 'off' ? false : null;
  } catch {
    return null;
  }
}

/**
 * The club's dolphins under water (Plan BG): the 3D loop rendered by tools/motion. Only from lg,
 * only once the form is on screen, paused while the tab is hidden. Below lg nothing of it is
 * fetched. It plays unless the device asks for reduced motion; either way a button stops or
 * starts it (WCAG 2.2.2: anything moving on its own past 5 s can be stopped), and the choice is kept.
 */
function Loop({ on }: { on: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);

  // After the first paint, so the form never waits for the video.
  useEffect(() => {
    const t = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(t);
  }, []);
  useEffect(() => {
    if (ready && on) setStarted(true);
  }, [ready, on]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (on && !document.hidden) void v.play().catch(() => {});
    else v.pause();
    const onVisibility = () => (document.hidden || !on ? v.pause() : void v.play().catch(() => {}));
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [on, started]);

  // Stopped before it ever played: the poster alone, and no video fetched.
  if (!started) return <img src={POSTER} alt="" decoding="async" className="absolute inset-0 h-full w-full object-cover" />;
  return (
    <video ref={video} autoPlay={on} muted loop playsInline poster={POSTER} className="absolute inset-0 h-full w-full object-cover">
      <source src="/motion/login-loop.webm" type="video/webm" />
      <source src="/motion/login-loop.mp4" type="video/mp4" />
    </video>
  );
}

/** The left half from lg, as drawn: the loop, the club's name, the line, the footer. */
export function LoginArt() {
  const wide = useMediaQuery('(min-width: 1024px)');
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [choice, setChoice] = useState(storedChoice);
  const on = choice ?? !still;
  const flip = () => {
    setChoice(!on);
    try {
      localStorage.setItem(MOTION_KEY, on ? 'off' : 'on');
    } catch {
      // Blocked storage: the choice lasts as long as the page.
    }
  };
  return (
    <section aria-label="HBAC" className="relative hidden overflow-hidden bg-navy-900 text-white lg:block">
      <div aria-hidden className="absolute inset-0">
        {wide && <Loop on={on} />}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(6,24,43,0)_52%,rgba(6,24,43,0.85)_78%,#06182b_100%)]" />
      </div>
      <div className="relative flex h-full flex-col justify-between px-16 py-12">
        <Link
          to={publicPaths.home}
          className="flex w-fit items-center gap-3 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
        >
          <img src="/logo/ava-white.webp" alt="" width={40} height={40} decoding="async" className="h-10 w-10 rounded-full" />
          <span className="text-lg font-extrabold tracking-tight">HBAC</span>
        </Link>
        <div className="flex max-w-[30rem] flex-col gap-4">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-brand-300">HUST Business Analytics Club</p>
          <p className="text-[44px] font-extrabold leading-[52px] tracking-[-0.025em]">
            Hệ thống nội bộ
            <br />của câu lạc bộ.
          </p>
        </div>
        <Footer className="text-navy-200 [&_a]:text-navy-100" />
      </div>
      <button
        type="button"
        onClick={flip}
        aria-label={on ? 'Dừng chuyển động' : 'Phát chuyển động'}
        title={on ? 'Dừng chuyển động' : 'Phát chuyển động'}
        className="absolute bottom-9 right-8 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
        data-testid="login-motion-toggle"
      >
        {on ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden className="translate-x-px" />}
      </button>
    </section>
  );
}

/** Below lg, as drawn: a navy band behind the top of the card, a faint dolphin crossing it. */
export function LoginBand() {
  return (
    <div className="lg:hidden">
      <div aria-hidden className="login-band absolute inset-x-0 top-0 h-[300px] overflow-hidden bg-navy-900">
        <div className="login-glow left-[-60px] top-[-80px] h-[260px] w-[260px] bg-brand-600" />
        <div className="login-glow login-glow-2 right-[-60px] top-[60px] h-[200px] w-[200px] bg-navy-500" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(186,230,253,0.16)_1px,transparent_1.2px)] bg-[length:24px_24px]" />
        <div className="login-swimmer opacity-35">
          <svg width="64" height="64" viewBox="-170 -170 340 340">
            <defs>
              <linearGradient id="login-dolphin" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#e0f2fe" />
                <stop offset="1" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
            <g transform={`rotate(${TILT_DEG})`}>
              <path d={DOLPHIN_PATH} fill="url(#login-dolphin)" />
            </g>
          </svg>
        </div>
      </div>
      <div className="relative flex flex-col gap-3.5 px-6 pt-14 text-white">
        <Link to={publicPaths.home} aria-label="Về trang chủ" className="w-fit rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
          <img src="/logo/ava-white.webp" alt="HBAC" width={44} height={44} decoding="async" className="h-11 w-11 rounded-full" />
        </Link>
        <p className="text-[26px] font-extrabold leading-8 tracking-[-0.02em]">
          Hệ thống nội bộ
          <br />của câu lạc bộ.
        </p>
        <p className="text-sm text-navy-100">Khu thành viên HBAC</p>
      </div>
    </div>
  );
}

/** The footer under the card on a phone. */
export function LoginFooter() {
  return <Footer className="mt-auto justify-center pb-7 pt-8 text-slate-500 lg:hidden dark:text-slate-400 [&_a]:text-brand-700 dark:[&_a]:text-brand-300" />;
}
