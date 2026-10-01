import type { BillKind } from '@hbac/contract';
import type { SplitMode } from './bill-form';

/**
 * The bill being written, kept for the tab's life (Plan AX): leaving the page by
 * mistake and coming back finds it as it was. Per member, sessionStorage only,
 * forgotten once the bill is created. No bank detail and no receipt is in it.
 */
export interface BillDraft {
  kind: BillKind;
  desc: string;
  amount: number;
  date: string;
  payer: string;
  selected: string[];
  mode: SplitMode;
  custom: Record<string, number>;
  tag: string;
  sendEmail: boolean;
}

const key = (memberId: string) => `hbac:bill-draft:${memberId}`;

/** Something worth keeping: an amount, a description or people. */
export function hasContent(d: BillDraft): boolean {
  return d.amount > 0 || d.desc.trim() !== '' || d.selected.length > 0;
}

/** A stored draft, or null when there is none or it is not one (an old shape, a hand edit). */
export function readDraft(store: Pick<Storage, 'getItem'> | null, memberId: string): BillDraft | null {
  try {
    const raw = store?.getItem(key(memberId));
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<BillDraft>;
    const ok =
      (d.kind === 'split' || d.kind === 'reimburse') &&
      typeof d.desc === 'string' &&
      Number.isSafeInteger(d.amount) && (d.amount as number) >= 0 &&
      typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date) &&
      typeof d.payer === 'string' &&
      Array.isArray(d.selected) && d.selected.every((x) => typeof x === 'string') &&
      (d.mode === 1 || d.mode === 2) &&
      d.custom !== null && typeof d.custom === 'object' &&
      Object.values(d.custom).every((n) => Number.isSafeInteger(n) && n >= 0) &&
      typeof d.tag === 'string' &&
      typeof d.sendEmail === 'boolean';
    return ok ? (d as BillDraft) : null;
  } catch {
    return null;
  }
}

export function writeDraft(store: Pick<Storage, 'setItem' | 'removeItem'> | null, memberId: string, d: BillDraft): void {
  try {
    if (hasContent(d)) store?.setItem(key(memberId), JSON.stringify(d));
    else store?.removeItem(key(memberId));
  } catch {
    // Storage full or blocked: the draft is a convenience, the form still works.
  }
}

export function clearDraft(store: Pick<Storage, 'removeItem'> | null, memberId: string): void {
  try {
    store?.removeItem(key(memberId));
  } catch {
    // As above.
  }
}

export function sessionStore(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}
