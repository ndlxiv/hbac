/**
 * "Thêm vào lịch" for an event's reminder mail (Plan DI F): links that open Google Calendar and Outlook on a new event
 * filled in. Nothing is served by us: the link carries only what the mail already says (title, time, place, a link back).
 * Times are Vietnam wall clock, as every event is stored.
 */

export interface CalendarEvent {
  title: string;
  /** `YYYY-MM-DD HH:MM[:SS]` or with a `T`, Vietnam time. */
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  details: string;
}

export interface CalendarLinks {
  google: string;
  outlook: string;
}

/** An event with no end is taken to last two hours. */
const DEFAULT_MINUTES = 120;

const parse = (s: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(s);
  return m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!) : null;
};
/** The wall-clock minute as `YYYYMMDDTHHMMSS` (Google, with ctz) and `YYYY-MM-DDTHH:MM:SS+07:00` (Outlook). */
const compact = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace(/[-:]/g, '');
const withZone = (ms: number) => `${new Date(ms).toISOString().slice(0, 19)}+07:00`;

export function calendarLinks(e: CalendarEvent): CalendarLinks | null {
  const start = parse(e.startsAt);
  if (start === null) return null;
  const parsedEnd = e.endsAt ? parse(e.endsAt) : null;
  const end = parsedEnd !== null && parsedEnd > start ? parsedEnd : start + DEFAULT_MINUTES * 60_000;
  const google = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${compact(start)}/${compact(end)}`,
    ctz: 'Asia/Ho_Chi_Minh',
    details: e.details,
    ...(e.location ? { location: e.location } : {}),
  });
  const outlook = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: e.title,
    startdt: withZone(start),
    enddt: withZone(end),
    body: e.details,
    ...(e.location ? { location: e.location } : {}),
  });
  return {
    google: `https://calendar.google.com/calendar/render?${google}`,
    outlook: `https://outlook.office.com/calendar/deeplink/compose?${outlook}`,
  };
}
