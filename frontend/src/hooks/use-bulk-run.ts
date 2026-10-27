import { friendlyError } from '@hbac/contract';
import { useState } from 'react';
import { useToast } from '../contexts/toast';
import { useAuthGuard } from './use-auth-guard';

/**
 * Doing the same thing to several rows of a list at once (Plan BW). Each row goes through the same action and
 * the same server rules as one, one after the other; a refusal is listed with its reason and never stops the
 * rest. No API action is added for it. True once it ran (a lapsed session also ends it).
 */
export function useBulkRun() {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [busy, setBusy] = useState(false);

  const each = async <T>(items: readonly T[], name: (item: T) => string, one: (item: T) => Promise<unknown>, done: (n: number) => string): Promise<boolean> => {
    setBusy(true);
    try {
      const failed: string[] = [];
      for (const item of items) {
        try {
          await one(item);
        } catch (e) {
          if (handleAuthError(e)) return true;
          failed.push(`${name(item)}: ${friendlyError(e)}`);
        }
      }
      const n = items.length - failed.length;
      if (failed.length === 0) toast.success(done(n));
      else toast.error(`Làm được ${n}/${items.length}. ${failed.join('; ')}`);
      return true;
    } finally {
      setBusy(false);
    }
  };

  return { busy, each };
}
