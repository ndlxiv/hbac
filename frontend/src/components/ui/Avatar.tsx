import { useState } from 'react';
import { initial } from '../../lib/avatar';

const TINT = 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200';

/**
 * A member's picture, or their initial when they have none (Plan AA). Also
 * the initial when the picture fails to load (staging keeps production's rows
 * but not its pictures). `className` sets the size and text size; `tint` the
 * colours of the initial.
 */
export function Avatar({ name, url, className = 'h-7 w-7 text-xs', tint = TINT }: { name: string; url?: string | null; className?: string; tint?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (url && broken !== url) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setBroken(url)}
        className={`${className} shrink-0 rounded-full bg-slate-100 object-cover dark:bg-navy-700`}
      />
    );
  }
  return (
    <span aria-hidden="true" className={`${className} ${tint} flex shrink-0 items-center justify-center rounded-full font-bold`}>
      {initial(name)}
    </span>
  );
}
