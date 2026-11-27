import { friendlyError } from '@hbac/contract';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { LinkFailure } from '../../lib/public-link';
import { usePublicLink } from '../../services/queries';


/**
 * The khoản a `?bill=` link names (Plan CK), for Thu/Chi, Duyệt and Cá nhân alike, which each carried a copy of this.
 *
 * - `openId`: the khoản whose dialog is open, set by the link once it resolves, or by the screen's own rows.
 * - `linked`: the khoản the link resolved to (Cá nhân finds its row with it).
 * - `gone`: the link names nothing this member may open; the dialog opens and says so.
 * - `failure`: the lookup failed for another reason (after one more try); the dialog says why and offers Thử lại.
 * - An old numeric link, or a UUID in capitals, takes the canonical address without a step in the history.
 * - `close` shuts the dialog and takes the link out of the address, so a reload does not open it again.
 */
export function useBillLink() {
  const [params, setParams] = useSearchParams();
  const ref = params.get('bill') || null;
  const link = usePublicLink('bills', ref);
  const [openId, setOpenId] = useState<number | null>(null);
  const resolved = link.data ?? null;

  useEffect(() => {
    // A new link replaces whatever was open: the khoản it names, or nothing while it says why it cannot.
    if (resolved) setOpenId(resolved.id);
    else if (link.gone || link.failed) setOpenId(null);
  }, [resolved, link.gone, link.failed]);

  useEffect(() => {
    if (!ref || !resolved || ref === resolved.publicId) return;
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.set('bill', resolved.publicId);
        return next;
      },
      { replace: true },
    );
  }, [ref, resolved, setParams]);

  const close = () => {
    setOpenId(null);
    if (!ref) return;
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.delete('bill');
        return next;
      },
      { replace: true },
    );
  };
  const failure: LinkFailure | null = link.failed ? { message: friendlyError(link.error), retry: () => void link.refetch() } : null;

  return { ref, openId, setOpenId, linked: resolved?.id ?? null, gone: link.gone, failure, close };
}
