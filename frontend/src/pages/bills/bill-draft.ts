import type { BillDraftData, ServerBillDraft } from '@hbac/contract';

/**
 * The bill being written (Plan AX, then Plan BM): kept in the tab as it is typed (instant, offline) and
 * on the account by the server (another device, tomorrow). Per member. No bank detail is in it.
 */
export type BillDraft = BillDraftData;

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
      typeof d.sendEmail === 'boolean' &&
      (d.step === undefined || (Number.isInteger(d.step) && d.step >= 1 && d.step <= 6));
    if (!ok) return null;
    // Only the draft's own fields: the tab's write time (`at`) stays out of it.
    const { at: _at, ...own } = d as Partial<BillDraft> & { at?: unknown };
    return { ...(own as BillDraft), step: d.step ?? 1 };
  } catch {
    return null;
  }
}

export function writeDraft(store: Pick<Storage, 'setItem' | 'removeItem'> | null, memberId: string, d: BillDraft): void {
  try {
    if (hasContent(d)) store?.setItem(key(memberId), JSON.stringify({ ...d, at: Date.now() }));
    else store?.removeItem(key(memberId));
  } catch {
    // Storage full or blocked: the draft is a convenience, the form still works.
  }
}

/** When the tab's copy was written (ms), 0 when unknown. */
export function readDraftAt(store: Pick<Storage, 'getItem'> | null, memberId: string): number {
  try {
    const at = Number((JSON.parse(store?.getItem(key(memberId)) ?? '{}') as { at?: unknown }).at);
    return Number.isFinite(at) ? at : 0;
  } catch {
    return 0;
  }
}

/**
 * Which copy to continue from when both the tab and the account hold one: the later written wins
 * (a tie goes to the account). 'none' when neither has anything.
 */
export function pickDraft(local: { draft: BillDraft | null; at: number }, server: ServerBillDraft | null | undefined): 'local' | 'server' | 'none' {
  const l = local.draft && hasContent(local.draft);
  const s = server && hasContent(server.data);
  if (l && s) return Date.parse(server.savedAt) >= local.at ? 'server' : 'local';
  if (s) return 'server';
  return l ? 'local' : 'none';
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
