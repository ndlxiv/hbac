import { parseVideoUrl } from '@hbac/contract';
import { useEffect, useRef, useState } from 'react';

/**
 * The recap video, embedded directly: the provider's player (~1 MB) is mounted
 * when the visitor scrolls within about a screen of it, and one press on its
 * own play button starts the video. Our own observer rather than the iframe's
 * loading="lazy", whose margin (1250 to 2500 px in Chrome) loaded the player
 * almost as soon as the HBAAC page opened.
 *
 * It used to be a thumbnail that swapped in the iframe on click, asking the
 * player to autoplay. Browsers (Safari above all) refuse autoplay with sound
 * inside an embedded player when the click happened outside it, so visitors
 * had to press play a second time.
 */
export function RecapVideo({ url, title }: { url: string; title: string }) {
  const video = parseVideoUrl(url);
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || near) return;
    if (!('IntersectionObserver' in window)) return setNear(true);
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near, video?.embedUrl]);

  if (!video) return null;

  const frame = video.vertical ? 'mx-auto aspect-[9/16] max-w-sm' : 'aspect-video';
  const label = title || 'Video recap HBAAC';

  return (
    <figure data-testid="recap-video">
      <div ref={box} className={`relative w-full overflow-hidden rounded-2xl bg-navy-900 shadow-lg ${frame}`}>
        {near && (
          <iframe
            src={video.embedUrl}
            title={label}
            className="absolute inset-0 h-full w-full"
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        )}
      </div>
      {title && <figcaption className="mt-3 text-center text-sm font-semibold text-slate-600 dark:text-slate-300">{title}</figcaption>}
    </figure>
  );
}
