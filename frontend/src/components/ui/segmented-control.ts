import { useEffect, useRef } from 'react';
import { useScrollFade } from '../../hooks/use-scroll-fade';

export const segmentSurface = 'gap-0.5 rounded-xl bg-slate-100 p-1 dark:bg-navy-900';
export const segmentRow = `no-scrollbar relative min-w-0 max-w-full overflow-x-auto ${segmentSurface}`;
export const segmentItem = 'rounded-lg motion-safe:transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 dark:focus-visible:outline-brand-400';
export const segmentChoice = (selected: boolean) => selected
  ? 'bg-white text-brand-700 shadow-sm forced-colors:[box-shadow:none] forced-colors:[outline:1px_solid_Highlight] forced-colors:-outline-offset-1 dark:bg-navy-700 dark:text-brand-300'
  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-navy-800 dark:hover:text-white';

export function useSegmentRow(value: string, count: number) {
  const row = useRef<HTMLDivElement>(null);
  const fade = useScrollFade(row, [count]);
  useEffect(() => {
    const list = row.current;
    const active = list?.querySelector<HTMLElement>('[aria-pressed="true"], [aria-selected="true"]');
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    const rowBox = list.getBoundingClientRect();
    const itemBox = active.getBoundingClientRect();
    if (itemBox.left < rowBox.left || itemBox.right > rowBox.right) {
      list.scrollLeft += (itemBox.left + itemBox.right - rowBox.left - rowBox.right) / 2;
    }
  }, [count, value]);
  return { row, fade };
}
