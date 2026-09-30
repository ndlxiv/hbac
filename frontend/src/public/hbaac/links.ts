/** Facebook paths that are not a page's own name, so no chat can be opened from them. */
const NOT_A_PAGE = new Set([
  'groups', 'events', 'share', 'sharer', 'watch', 'photo', 'photos', 'story.php', 'permalink.php', 'hashtag', 'reel', 'login', 'messages',
]);

/**
 * The address that opens a chat with the club's Fanpage (Messenger on a phone,
 * the page's inbox on a computer), made from the Fanpage link an editor typed:
 * `facebook.com/hbac.bkhn` → `m.me/hbac.bkhn`. A link Messenger already
 * understands is kept; one that names no page gives `null`, and the caller
 * falls back to the Fanpage itself.
 */
export function messengerLink(fanpageUrl: string): string | null {
  let u: URL;
  try {
    u = new URL(fanpageUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  if (u.hostname === 'm.me' || u.hostname.replace(/^www\./, '') === 'messenger.com') return u.href;
  const host = u.hostname.replace(/^(www|m|web)\./, '');
  if (host !== 'facebook.com' && host !== 'fb.com') return null;

  const parts = u.pathname.split('/').filter(Boolean);
  const id = u.searchParams.get('id');
  if (parts[0] === 'profile.php') return id && /^\d+$/.test(id) ? `https://m.me/${id}` : null;
  // facebook.com/people/Name/123… and facebook.com/pages/Name/123…
  if ((parts[0] === 'people' || parts[0] === 'pages') && parts[2] && /^\d+$/.test(parts[2])) return `https://m.me/${parts[2]}`;
  const name = parts[0];
  if (!name || NOT_A_PAGE.has(name.toLowerCase()) || !/^[A-Za-z0-9.\-]+$/.test(name)) return null;
  return `https://m.me/${name}`;
}
