import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { PageBar } from '../../components/ui/PageBar';
import { usePaged } from '../../hooks/use-paged';
import { useTallest } from '../../hooks/use-tallest';
import { mostBillsOnAPage, pageGroups, sharesOf, type BillGroup, type ShareRow } from './approval-groups';

/**
 * One Duyệt tab's cards in pages (Plan BK): bills, my bills, refunds. Each card carries its gap
 * below it, so "Tự động" measures a whole step; cards differ in height, so the list keeps the
 * tallest page shown and the bar stands still. Mounted with its tab, so the screen is measured once
 * the cards are there.
 */
export function PagedCards<T>({ items, id, prefix, resetKey, rowEstimate, noun, note, gap = 'pb-4', itemKey, children }: {
  items: T[];
  id: string;
  prefix: string;
  resetKey?: unknown;
  rowEstimate: number;
  noun: string;
  note?: ReactNode;
  /** The space under each card, as the list had it. */
  gap?: 'pb-3' | 'pb-4';
  itemKey: (item: T) => string | number;
  children: (item: T) => ReactNode;
}) {
  const paged = usePaged(items, { id, prefix, rowEstimate, resetKey });
  const tallest = useTallest(paged.pages > 1, `${paged.per}|${String(resetKey ?? '')}`);
  const setRef = (el: HTMLDivElement | null) => {
    (paged.listRef as MutableRefObject<HTMLElement | null>).current = el;
    tallest.ref.current = el;
  };
  return (
    <>
      <div ref={setRef} style={tallest.minHeight ? { minHeight: tallest.minHeight } : undefined}>
        {paged.rows.map((item) => (
          <div key={itemKey(item)} className={gap}>
            {children(item)}
          </div>
        ))}
      </div>
      {/* The cards are cards of their own, so the bar stands under them without a line of its own. */}
      <PageBar paged={paged} noun={noun} note={note} className="!mt-0 !border-t-0 !px-0 !pt-0" />
    </>
  );
}

/**
 * A tab of shares under their bills (Thanh toán, Chưa thu, Chờ người khác), paged by share so each
 * page is about as tall as the next (Plan BK, 18/10/2026: paging by whole bills moved the bar by
 * 940 px). A bill cut across two pages shows its card on both, the second marked "(tiếp)"; the card
 * keeps the whole bill for its count, total and actions. "Tự động" measures a share row: the first
 * card's list of rows is the one handed to the measure.
 */
export function PagedShares<T extends ShareRow>({ groups, id, prefix, resetKey, children }: {
  groups: Array<BillGroup<T>>;
  id: string;
  prefix: string;
  resetKey?: unknown;
  children: (page: { group: BillGroup<T>; rows: T[]; cont: boolean }, listRef: MutableRefObject<never> | undefined) => ReactNode;
}) {
  const shares = sharesOf(groups);
  const paged = usePaged(shares, { id, prefix, rowEstimate: 64, resetKey });
  const tallest = useTallest(paged.pages > 1, `${paged.per}|${String(resetKey ?? '')}`);
  const shown = pageGroups(paged.rows);

  // The tallest page foretold: a full page of ordinary rows (a share with a longer note, a few in a
  // hundred, is left to useTallest) and as many card heads as the page with the most bills, so the
  // bar stands still from the first page, not only once the page with the most bills has been seen.
  // Measured again once the fonts are in, since text set in the fallback font is shorter.
  const holder = useRef<HTMLDivElement | null>(null);
  const unitKey = `${paged.per}|${String(resetKey ?? '')}`;
  const [unit, setUnit] = useState({ key: unitKey, row: 0, head: 0 });
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => live && setFonts((n) => n + 1));
    return () => {
      live = false;
    };
  }, []);
  useLayoutEffect(() => {
    let row = Infinity;
    let head = 0;
    for (const card of holder.current?.children ?? []) {
      const list = card.querySelector('ul');
      if (!list) continue;
      head = Math.max(head, (card as HTMLElement).offsetHeight - list.offsetHeight);
      // The first row has no divider above it: the others are a whole step.
      for (const li of [...list.children].slice(1)) row = Math.min(row, (li as HTMLElement).offsetHeight);
    }
    if (!head) return;
    if (row === Infinity) row = (holder.current?.querySelector('ul > li') as HTMLElement | null)?.offsetHeight ?? 0;
    setUnit((u) => {
      const base = u.key === unitKey ? u : { key: unitKey, row: 0, head: 0 };
      const next = { key: unitKey, row: Math.max(base.row, row), head: Math.max(base.head, head) };
      return next.row === u.row && next.head === u.head && u.key === unitKey ? u : next;
    });
  }, [paged.page, unitKey, fonts, paged.rows.length]);
  const foretold = paged.pages > 1 && unit.key === unitKey && unit.row > 0 ? Math.ceil(paged.per * unit.row + mostBillsOnAPage(shares, paged.per) * unit.head) : 0;
  const minHeight = Math.max(foretold, tallest.minHeight ?? 0) || undefined;
  const setRef = (el: HTMLDivElement | null) => {
    holder.current = el;
    tallest.ref.current = el;
  };
  return (
    <>
      <div ref={setRef} style={minHeight ? { minHeight } : undefined}>
        {shown.map((g, i) => (
          <div key={g.group.billId} className="pb-4">
            {children(g, i === 0 ? paged.listRef : undefined)}
          </div>
        ))}
      </div>
      <PageBar paged={paged} noun="khoản" note={`, ${groups.length} bill`} className="!mt-0 !border-t-0 !px-0 !pt-0" />
    </>
  );
}
