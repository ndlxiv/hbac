import { useId, useState } from 'react';
import { joinNames, nameListParts } from '../../lib/name-list';

/**
 * Names inside a sentence: a few, then "và N người khác" as a button that shows them all where they stand, and
 * "Thu gọn" to fold them again (Plan CP 2). `strong` sets the names in bold, as the khoản's history does.
 */
export function NameList({ names, max = 3, strong = false }: { names: readonly string[]; max?: number; strong?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const { shown, rest } = nameListParts(names, max);
  const Name = strong ? 'strong' : 'span';
  const all = open || rest === 0 ? names : shown;
  const link = 'font-semibold text-brand-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 rounded dark:text-brand-300 dark:focus-visible:ring-brand-400';
  if (rest === 0) return <Name className={strong ? 'font-semibold' : undefined}>{joinNames(names)}</Name>;
  return (
    <span id={id}>
      <Name className={strong ? 'font-semibold' : undefined}>{open ? joinNames(all) : all.join(', ')}</Name>
      {open ? (
        <>
          {' '}
          <button type="button" className={link} aria-expanded aria-controls={id} onClick={() => setOpen(false)}>Thu gọn</button>
        </>
      ) : (
        <>
          {' và '}
          <button type="button" className={link} aria-expanded={false} aria-controls={id} onClick={() => setOpen(true)}>{rest} người khác</button>
        </>
      )}
    </span>
  );
}
