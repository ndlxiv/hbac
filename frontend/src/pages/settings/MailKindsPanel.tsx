import { DEFAULT_MAILED_KINDS, friendlyError, MAIL_GROUP_LABEL, MAIL_GROUPS, MAIL_NOTIFY_KEY, MAILABLE_KINDS, mailedKinds, storeMailedKinds, type NotificationKind, type Settings } from '@hbac/contract';
import { Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useUpdateSettings } from '../../services/queries';

/**
 * Which notifications also go by mail (Plan CL 3, Thông báo → Tự động): the club's choice, the defaults chosen
 * 27/11/2026 until an administrator changes it. Each member may still turn a group off for themselves (Cài đặt →
 * Thông báo qua mail). An announcement goes by mail when its sender ticks "Gửi kèm email", so it is not in this list.
 */
export function MailKindsPanel({ settings }: { settings: Settings }) {
  const stored = String(settings.configs.find((c) => c.key === MAIL_NOTIFY_KEY)?.value ?? '');
  const saved = useMemo(() => mailedKinds(stored), [stored]);
  const [chosen, setChosen] = useState<NotificationKind[]>(saved);
  useEffect(() => setChosen(saved), [saved]);
  const save = useUpdateSettings();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const dirty = storeMailedKinds(chosen) !== storeMailedKinds(saved);
  const isDefault = storeMailedKinds(chosen) === storeMailedKinds([...DEFAULT_MAILED_KINDS]);

  const kindsOf = (g: (typeof MAIL_GROUPS)[number]) =>
    (Object.entries(MAILABLE_KINDS) as Array<[NotificationKind, { group: string; label: string }]>).filter(([k, v]) => v.group === g && k !== 'ANNOUNCEMENT');
  const toggle = (k: NotificationKind, on: boolean) => setChosen((c) => (on ? [...c, k] : c.filter((x) => x !== k)));
  const submit = async () => {
    try {
      await save.mutateAsync({ [MAIL_NOTIFY_KEY]: chosen });
      toast.success(chosen.length ? `Đã lưu: ${chosen.length} loại thông báo gửi kèm mail` : 'Đã tắt mail cho mọi thông báo');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <section aria-labelledby="mail-kinds-title" className={`${ui.card} !p-0 overflow-hidden`} data-testid="mail-kinds">
      <div className="border-b border-slate-100 px-5 py-4 dark:border-navy-700">
        <h2 id="mail-kinds-title" className="text-sm font-bold text-slate-800 dark:text-slate-100">Thông báo gửi kèm mail</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Mail đi ngay khi có thông báo. Thành viên vẫn tự tắt được từng nhóm trong Cài đặt, Thông báo qua mail.
        </p>
      </div>
      <div className="grid gap-5 p-5 sm:grid-cols-2">
        {MAIL_GROUPS.filter((g) => kindsOf(g).length).map((g) => (
          <fieldset key={g} className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{MAIL_GROUP_LABEL[g].title}</legend>
            {kindsOf(g).map(([k, v]) => (
              <label key={k} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                <input type="checkbox" className="mt-0.5" checked={chosen.includes(k)} onChange={(e) => toggle(k, e.target.checked)} />
                {v.label}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 dark:border-navy-700">
        <button type="button" onClick={() => setChosen([...DEFAULT_MAILED_KINDS])} disabled={isDefault} className="-my-2 py-2 text-sm font-semibold text-brand-700 hover:underline disabled:text-slate-500 disabled:no-underline dark:text-brand-300 dark:disabled:text-slate-400">
          {isDefault ? 'Đang dùng mặc định' : 'Về mặc định'}
        </button>
        <button type="button" onClick={() => void submit()} disabled={!dirty || save.isPending} className={ui.button.primary} data-testid="mail-kinds-save">
          {save.isPending && <Loader2 size={16} className="animate-spin" aria-hidden />} {dirty ? 'Lưu' : 'Đã lưu'}
        </button>
      </div>
    </section>
  );
}
