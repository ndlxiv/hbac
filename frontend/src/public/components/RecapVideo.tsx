import { parseVideoUrl } from '@hbac/contract';
import { Play } from 'lucide-react';
import { useState } from 'react';

/**
 * A recap video that costs nothing until pressed: a thumbnail and a play
 * button first, the provider's iframe (and its trackers, and ~1 MB of player)
 * only after the visitor asks for it.
 */
export function RecapVideo({ url, title }: { url: string; title: string }) {
  const video = parseVideoUrl(url);
  const [playing, setPlaying] = useState(false);
  if (!video) return null;

  const frame = video.vertical ? 'mx-auto aspect-[9/16] max-w-sm' : 'aspect-video';
  const label = title || 'Video recap HBAAC';

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl bg-navy-900 shadow-lg ${frame}`} data-testid="recap-video">
      {playing ? (
        <iframe
          src={video.embedUrl}
          title={label}
          className="absolute inset-0 h-full w-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button
          onClick={() => setPlaying(true)}
          aria-label={`Phát ${label}`}
          className="group absolute inset-0 flex h-full w-full items-center justify-center focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-400/60"
        >
          {video.thumbnail ? (
            <img src={video.thumbnail} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80 transition-opacity group-hover:opacity-100" />
          ) : (
            <span aria-hidden className="absolute inset-0 bg-gradient-to-br from-navy-800 via-navy-700 to-brand-700" />
          )}
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow-xl transition-transform group-hover:scale-110">
            <Play size={28} className="translate-x-0.5" fill="currentColor" />
          </span>
          {title && (
            <span className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-4 text-left text-sm font-bold text-white">
              {title}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
