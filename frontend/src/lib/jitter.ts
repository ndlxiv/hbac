/**
 * A polling interval with ±20% spread (Plan AE 1.2), so tabs opened together
 * do not keep hitting the Worker in the same second. Mastodon's web client
 * does the same for its fallback poll.
 *
 * The spread is drawn from when the query last fetched, not at random each
 * call: React Query asks for the interval on every render and restarts its
 * timer whenever the answer changes, so a fresh random number per call pushed
 * the next poll back on every re-render.
 */
export const jitter = (ms: number, spread = 0.2, random: () => number = Math.random): number =>
  Math.round(ms * (1 - spread + 2 * spread * random()));

/** A number in [0, 1) fixed by `seed`: the same seed, the same number. */
export function seeded(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** `ms` spread ±20%, the same for as long as the query's last fetch stays the same. */
export const spreadFor = (ms: number, lastFetch: number): number => jitter(ms, 0.2, () => seeded(lastFetch));

/** For React Query's refetchInterval. */
export const every = (ms: number) => (query?: { state: { dataUpdatedAt: number } }) => spreadFor(ms, query?.state.dataUpdatedAt ?? 0);
