import { parseVideoUrl } from '@hbac/contract';
import { useEffect, useRef, useState } from 'react';
import { Pic } from './ui';

/**
 * The recap, framed like a cinema screen as in the mock (Plan AN), played only
 * when pressed (docs/decisions.md) and with one press.
 *
 * Browsers start a video with sound only for a press made in the player itself:
 * a press on our poster that then loads the player was answered, on Safari and on
 * phones, with the player's own play button, a second press (01/10/2026). So the
 * player loads, without playing, once the recap is about a screen away, and sits
 * under the poster; the poster then lets presses through to it, and the visitor's
 * press is the player's own. The poster fades when the player takes the press.
 *
 * "Ready" is YouTube's own onReady, asked for through its message channel: a press
 * between the frame loading and the player starting up was lost. From the keyboard,
 * Tab goes into the player itself (the poster fades as it takes focus) and Enter
 * there is the visitor's own press. Pressed before the player is ready, it falls
 * back to asking the player to start, which those browsers may still refuse.
 */
export function RecapCinema({ url, poster, title }: { url: string; poster: string; title: string }) {
  const video = parseVideoUrl(url);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  // near: the player is loading under the poster; ready: it has loaded and takes presses;
  // asked: pressed before it was ready (reload it asking to start); playing: the poster is gone.
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [asked, setAsked] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || near) return;
    if (!('IntersectionObserver' in window)) return setNear(true);
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '700px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  // A press inside the player moves focus into its frame: the page loses focus to it.
  useEffect(() => {
    if (!ready || playing) return;
    const onBlur = () => window.setTimeout(() => document.activeElement === frame.current && setPlaying(true), 0);
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [ready, playing]);

  // YouTube's message channel: it says when the player is ready and when it plays.
  useEffect(() => {
    if (!near) return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return;
      try {
        const d = JSON.parse(e.data) as { event?: string; info?: number | { playerState?: number } };
        if (d.event === 'onReady' || d.event === 'initialDelivery') setReady(true);
        const state = typeof d.info === 'number' ? d.info : d.info?.playerState;
        if ((d.event === 'onStateChange' || d.event === 'infoDelivery') && state === 1) setPlaying(true);
      } catch {
        // Not a player message.
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [near]);

  useEffect(() => {
    if (!asked || playing) return;
    // A player that never says it loaded (a blocked frame) must not keep the poster forever.
    const t = window.setTimeout(() => setPlaying(true), 5000);
    return () => window.clearTimeout(t);
  }, [asked, playing]);

  if (!video) return null;
  const yt = video.provider === 'youtube';
  const start = yt ? '&autoplay=1' : '&autoplay=true';
  // enablejsapi lets the keyboard path ask the player to play; playsinline keeps iPhones in the page.
  const base = yt ? `${video.embedUrl}&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}` : video.embedUrl;
  const src = asked ? `${base}${start}` : base;
  const shape = video.vertical ? 'mx-auto aspect-[9/16] max-w-sm' : 'aspect-video';

  const press = () => {
    setNear(true);
    setAsked(true);
  };
  const loaded = () => {
    if (asked) return setPlaying(true);
    // YouTube answers on its channel once asked to; any other player is ready when loaded.
    if (yt) frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'recap', channel: 'widget' }), '*');
    else setReady(true);
  };

  return (
    // Never taller than the screen: on a short 16:9 laptop the width follows the height.
    <figure className="mx-auto w-full max-w-[min(1152px,calc((100svh_-_12rem)*16/9))]">
      <div className="rounded-[30px] bg-gradient-to-br from-hbaac-pink via-hbaac-violet to-brand-300 p-[2px] shadow-[0_30px_80px_rgba(0,0,0,0.45),0_0_60px_rgba(255,62,165,0.25)]">
        <div ref={box} className={`group relative overflow-hidden rounded-[28px] bg-hbaac-ink ${shape}`}>
          {(near || asked) && (
            <iframe
              ref={frame}
              key={src}
              src={src}
              title={title}
              onLoad={loaded}
              className="absolute inset-0 h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
          <button
            type="button"
            onClick={press}
            disabled={asked && !playing}
            // Once the player takes presses, the keyboard goes to it directly.
            tabIndex={ready ? -1 : 0}
            aria-hidden={ready || undefined}
            aria-label={`Phát video: ${title}`}
            // Once the player is ready the poster lets presses through to it (see above).
            className={`absolute inset-0 h-full w-full transition-opacity duration-500 focus-visible:outline-none motion-reduce:transition-none ${
              playing ? 'pointer-events-none opacity-0' : ready ? 'pointer-events-none opacity-100' : 'opacity-100'
            }`}
          >
            {poster ? (
              <Pic image={poster} alt="" widths={[960, 1440]} sizes="(min-width: 1200px) 1152px, 100vw" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              video.thumbnail && <img src={video.thumbnail} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            )}
            <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-hbaac-ink/10 from-40% to-hbaac-ink/85" />
            {/* Only the button: no line under it (decided 30/09/2026). */}
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/70 bg-hbaac-pink/90 shadow-[0_0_0_14px_rgba(255,62,165,0.18),0_0_48px_rgba(255,62,165,0.7)] transition-transform duration-300 group-hover:scale-105 group-focus-within:ring-4 group-focus-within:ring-white sm:h-[104px] sm:w-[104px] motion-reduce:transition-none">
                {asked && !playing ? (
                  <span aria-hidden className="h-7 w-7 animate-spin rounded-full border-[3px] border-white/40 border-t-white sm:h-9 sm:w-9" />
                ) : (
                  <svg viewBox="0 0 24 24" fill="#ffffff" aria-hidden className="h-7 w-7 sm:h-10 sm:w-10">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </span>
            </span>
            <span className="absolute inset-x-4 bottom-4 hidden text-left text-lg font-extrabold sm:block md:inset-x-8 md:bottom-7 md:text-xl">{title}</span>
          </button>
        </div>
      </div>
    </figure>
  );
}
