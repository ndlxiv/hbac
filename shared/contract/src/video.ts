/**
 * Recap video links for the HBAAC page.
 *
 * Only YouTube and Facebook are accepted, and the page never embeds the
 * pasted string itself: it rebuilds an embed URL on those two hosts from the
 * parsed id. The CSP's frame-src allows exactly those two origins.
 */

export interface ParsedVideo {
  provider: 'youtube' | 'facebook';
  /** YouTube: the 11-character id. Facebook: the canonical video URL. */
  id: string;
  /** What the iframe loads, lazily, as the visitor scrolls near it. No autoplay:
   *  the visitor presses the provider's own play button, one click everywhere. */
  embedUrl: string;
  /** A preview image, when the provider exposes one publicly (YouTube only). */
  thumbnail: string | null;
  /** Shorts and reels are portrait. */
  vertical: boolean;
}

const YT_ID = /^[\w-]{11}$/;
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
const FB_HOSTS = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com']);

function youtube(id: string, vertical: boolean): ParsedVideo | null {
  if (!YT_ID.test(id)) return null;
  return {
    provider: 'youtube',
    id,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    vertical,
  };
}

function facebook(href: string, vertical: boolean): ParsedVideo {
  return {
    provider: 'facebook',
    id: href,
    embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(href)}&show_text=false`,
    thumbnail: null,
    vertical,
  };
}

export function parseVideoUrl(raw: string): ParsedVideo | null {
  let u: URL;
  try {
    u = new URL(String(raw ?? '').trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase();
  const parts = u.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') return parts[0] ? youtube(parts[0], false) : null;
  if (YT_HOSTS.has(host)) {
    if (parts[0] === 'watch') return youtube(u.searchParams.get('v') ?? '', false);
    if (parts[0] === 'shorts' && parts[1]) return youtube(parts[1], true);
    if ((parts[0] === 'live' || parts[0] === 'embed') && parts[1]) return youtube(parts[1], false);
    return null;
  }

  if (host === 'fb.watch') return parts[0] ? facebook(`https://fb.watch/${parts[0]}/`, false) : null;
  if (FB_HOSTS.has(host)) {
    // /<page>/videos/<id>, /watch/?v=<id>, /reel/<id>
    const videosAt = parts.indexOf('videos');
    if (videosAt >= 0 && /^\d+$/.test(parts[videosAt + 1] ?? '')) {
      return facebook(`https://www.facebook.com/${parts.slice(0, videosAt + 2).join('/')}`, false);
    }
    if (parts[0] === 'watch' && /^\d+$/.test(u.searchParams.get('v') ?? '')) {
      return facebook(`https://www.facebook.com/watch/?v=${u.searchParams.get('v')}`, false);
    }
    if (parts[0] === 'reel' && /^\d+$/.test(parts[1] ?? '')) return facebook(`https://www.facebook.com/reel/${parts[1]}`, true);
  }
  return null;
}
