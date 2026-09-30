import type { CompetitionContent } from '@hbac/contract';
import { hbaacPhase } from '../hbaac/phase';

/**
 * What the club home page says about HBAAC (Plan AO), from the competition's
 * own copy: nothing here is typed twice. A part left empty on the HBAAC page is
 * left out here too; the registration button only while sign-ups are open.
 */
export interface HbaacTeaser {
  tagline: string;
  stats: CompetitionContent['stats'];
  image: string;
  registerUrl: string | null;
}

export function hbaacTeaser(c: CompetitionContent, now: number): HbaacTeaser {
  const open = hbaacPhase(c, now) === 'open';
  return {
    tagline: c.tagline.trim(),
    stats: c.stats.filter((s) => s.value.trim() && s.label.trim()).slice(0, 4),
    // The finalists, judges and organisers together (decided 30/09/2026); the key visual only as a last resort.
    image: c.recapPoster || c.photos[0]?.image || c.keyVisual,
    registerUrl: open && c.registerUrl ? c.registerUrl : null,
  };
}
