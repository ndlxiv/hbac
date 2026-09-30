import { parseVideoUrl } from '@hbac/contract';
import { Play } from 'lucide-react';
import { useState } from 'react';
import { Pic } from './ui';

/**
 * The recap, framed like a cinema screen (Plan AN). Nothing from the video
 * provider loads until the visitor presses play: the page stays light on a
 * phone, and a visitor who never watches downloads none of the ~1 MB player.
 *
 * Pressing play mounts the player asking it to start. Most browsers honour that
 * (the press was the visitor's); where one does not (Safari, with sound), the
 * player shows its own play button, a second press at worst.
 */
export function RecapCinema({ url, poster, title, caption }: { url: string; poster: string; title: string; caption?: string }) {
  const video = parseVideoUrl(url);
  const [playing, setPlaying] = useState(false);
  if (!video) return null;

  const src = `${video.embedUrl}${video.provider === 'youtube' ? '&autoplay=1' : '&autoplay=true'}`;
  const frame = video.vertical ? 'mx-auto aspect-[9/16] max-w-sm' : 'aspect-video';

  return (
    <figure className="mx-auto w-full max-w-5xl">
      <div className="rounded-[1.9rem] bg-gradient-to-br from-hbaac-pink via-hbaac-violet to-brand-300 p-[2px] shadow-[0_30px_80px_rgba(0,0,0,0.45),0_0_60px_rgba(255,62,165,0.25)]">
        <div className={`relative overflow-hidden rounded-[1.8rem] bg-hbaac-ink ${frame}`}>
          {playing ? (
            <iframe
              src={src}
              title={title}
              className="absolute inset-0 h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              aria-label={`Phát video: ${title}`}
              className="group absolute inset-0 flex h-full w-full flex-col items-center justify-center gap-4 focus-visible:outline-none"
            >
              {poster ? (
                <Pic image={poster} alt="" widths={[960, 1440]} sizes="(min-width: 1024px) 1024px, 100vw" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                video.thumbnail && <img src={video.thumbnail} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              )}
              <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-hbaac-ink/10 via-hbaac-ink/20 to-hbaac-ink/85" />
              <span className="relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-white/70 bg-hbaac-hot shadow-[0_0_0_12px_rgba(255,62,165,0.18),0_0_48px_rgba(255,62,165,0.7)] transition-transform group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-white sm:h-24 sm:w-24 motion-reduce:transition-none">
                <Play size={36} fill="currentColor" className="ml-1 text-white" />
              </span>
              {caption && <span className="relative text-sm font-semibold text-white sm:text-base">{caption}</span>}
              <span className="absolute inset-x-4 bottom-4 hidden text-left sm:inset-x-8 sm:bottom-7 sm:block">
                <span className="block text-lg font-extrabold md:text-xl">{title}</span>
              </span>
            </button>
          )}
        </div>
      </div>
    </figure>
  );
}
