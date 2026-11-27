/**
 * When the screen sending a campaign rests between rounds (Plan CI, Plan CK).
 *
 * A round that moved nothing (another screen's round or the minute job holds the rest) is followed by a short wait,
 * never by a loop of empty calls. It compares a round with the one before it, not with the cached campaign: the page
 * caches the campaign under the address's UUID, the pump knows its number, and reading the cache by the number found
 * nothing, so the wait never came.
 */
export const STALLED_WAIT_MS = 3_000;

/** Mails gone (sent or failed) by the end of a round. */
export const roundDone = (r: { sent: number; failed: number }): number => r.sent + r.failed;

/** True when this round moved nothing past the last one seen; the first round is never held back. */
export function roundStalled(lastDone: number | null, r: { sent: number; failed: number }): boolean {
  return lastDone !== null && roundDone(r) <= lastDone;
}
