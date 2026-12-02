import { DEFAULT_MAILED_KINDS, friendlyError, MAIL_NOTIFY_KEY, mailedKinds, storeMailedKinds, type NotificationKind, type Settings } from '@hbac/contract';
import { useMemo, useState } from 'react';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useUpdateSettings } from '../../services/queries';

/**
 * Which notifications also go by mail, the club's choice (`MAIL_NOTIFY_KINDS`): read from the settings, one switch saved as
 * pressed. Shared by the Gửi kèm mail section and the reminder rows, so a kind has one switch wherever it is shown.
 */
export function useMailedKinds(settings: Settings) {
  const stored = String(settings.configs.find((c) => c.key === MAIL_NOTIFY_KEY)?.value ?? '');
  const saved = useMemo(() => mailedKinds(stored), [stored]);
  const save = useUpdateSettings();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  // What is being saved shows at once; the server's answer replaces it.
  const [pending, setPending] = useState<NotificationKind[] | null>(null);
  const chosen = pending ?? saved;
  const isDefault = storeMailedKinds(chosen) === storeMailedKinds([...DEFAULT_MAILED_KINDS]);

  const store = async (next: NotificationKind[], done: string) => {
    setPending(next);
    try {
      await save.mutateAsync({ [MAIL_NOTIFY_KEY]: next });
      toast.success(done);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setPending(null);
    }
  };
  const toggle = (k: NotificationKind, title: string, on: boolean) =>
    void store(on ? [...chosen, k] : chosen.filter((x) => x !== k), on ? `Đã bật mail: ${title}` : `Đã tắt mail: ${title}`);
  const reset = () => void store([...DEFAULT_MAILED_KINDS], 'Đã về mặc định');
  return { chosen, toggle, reset, isDefault, saving: save.isPending };
}
