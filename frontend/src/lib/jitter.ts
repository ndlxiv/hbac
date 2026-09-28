/**
 * A polling interval with ±20% spread (Plan AE 1.2), drawn again for every
 * round, so tabs opened together do not keep hitting the Worker in the same
 * second. Mastodon's web client does the same for its fallback poll.
 */
export const jitter = (ms: number, spread = 0.2, random: () => number = Math.random): number =>
  Math.round(ms * (1 - spread + 2 * spread * random()));

/** For React Query's refetchInterval: a new spread each time it is asked. */
export const every = (ms: number) => () => jitter(ms);
