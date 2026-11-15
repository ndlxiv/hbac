import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { useConfirm } from '../contexts/confirm';

/**
 * Asks before work that is not saved is lost (Plan CB): closing or reloading the tab gets the
 * browser's own question, moving to another screen in the app gets ours. Returns `allow`, to call
 * just before a navigation the screen makes on purpose (after saving, after deleting).
 */
export function useLeaveGuard(dirty: boolean, message = 'Thay đổi chưa được lưu sẽ mất. Rời trang?'): { allow: () => void } {
  const confirm = useConfirm();
  const allowed = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !allowed.current && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (allowed.current) return;
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void confirm(message, { title: 'Rời trang?', confirmText: 'Rời trang', danger: true }).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm, message]);

  return { allow: () => { allowed.current = true; } };
}
