/** Which events the list shows (Plan BD): all, those still to start, or those started. */
export type EventFilter = 'all' | 'upcoming' | 'past';

/**
 * Events split by their start against now, both Vietnam wall-clock strings 'YYYY-MM-DDTHH:mm'
 * (compared as text: same zone, same shape). An event on screen right now counts as upcoming:
 * it is still being run. Upcoming soonest first; past most recent first.
 */
export function filterEvents<T extends { startsAt: string; live: boolean }>(events: T[], filter: EventFilter, now: string): T[] {
  const upcoming = (e: T) => e.live || e.startsAt >= now;
  if (filter === 'upcoming') return events.filter(upcoming).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  if (filter === 'past') return events.filter((e) => !upcoming(e)).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return events;
}

/** The date block of a row: "TH 10" over "20" (month and day of a wall-clock string). */
export function dateBlock(startsAt: string): { month: string; day: string } {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(startsAt);
  return m ? { month: `TH ${Number(m[1])}`, day: m[2]! } : { month: '', day: '' };
}
