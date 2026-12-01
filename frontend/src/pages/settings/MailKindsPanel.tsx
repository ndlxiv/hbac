import { DEFAULT_MAILED_KINDS, friendlyError, MAIL_GROUP_LABEL, MAIL_GROUPS, MAIL_NOTIFY_KEY, MAILABLE_KINDS, mailedKinds, storeMailedKinds, type MailGroup, type NotificationKind, type Settings } from '@hbac/contract';
import { useMemo, useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useUpdateSettings } from '../../services/queries';
import { Switch } from '../../components/ui/Switch';
import { SettingsCard, SettingsRow } from './settings-ui';
import { kindRow } from './mail-kinds';

const kindsOf = (g: MailGroup) =>
  (Object.entries(MAILABLE_KINDS) as Array<[NotificationKind, { group: MailGroup; label: string }]>).filter(([k, v]) => v.group === g && k !== 'ANNOUNCEMENT');

/**
 * Which notifications also go by mail (Plan CL 3), the club's choice; in Cài đặt → Thông báo tự động since Plan DN,
 * one row and switch per kind, saved as pressed, grouped as the member's own Thông báo qua mail. Each member may still
 * turn a group off for themselves. An announcement goes by mail when its sender ticks "Gửi kèm email", so it is not here.
 */
export function MailKindsPanel({ settings }: { settings: Settings }) {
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

  return (
    <div className={ui.stack} data-testid="mail-kinds">
      <p className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">
        Thông báo nào cũng gửi kèm mail, ngay khi có. Thành viên vẫn tự tắt được từng nhóm trong Cài đặt, Thông báo qua mail.
      </p>
      {MAIL_GROUPS.filter((g) => kindsOf(g).length).map((g) => (
        <SettingsCard key={g} label={`Gửi kèm mail: ${MAIL_GROUP_LABEL[g].title}`} title={`Gửi kèm mail: ${MAIL_GROUP_LABEL[g].title}`}>
          {kindsOf(g).map(([k, v]) => {
            const row = kindRow(v.label);
            return (
              <SettingsRow key={k} label={row.title} hint={row.hint} end>
                <Switch on={chosen.includes(k)} label={`Gửi kèm mail: ${row.title}`} disabled={save.isPending} onChange={(on) => toggle(k, row.title, on)} />
              </SettingsRow>
            );
          })}
        </SettingsCard>
      ))}
      <SettingsCard label="Mặc định">
        <SettingsRow label="Mặc định của CLB" hint={isDefault ? 'Đang dùng các loại CLB chọn sẵn.' : 'Bật lại các loại CLB chọn sẵn, tắt các loại khác.'} end>
          <button
            type="button"
            disabled={isDefault || save.isPending}
            onClick={() => void store([...DEFAULT_MAILED_KINDS], 'Đã về mặc định')}
            className={ui.button.secondarySm}
            data-testid="mail-kinds-default"
          >
            {isDefault ? 'Đang dùng' : 'Về mặc định'}
          </button>
        </SettingsRow>
      </SettingsCard>
    </div>
  );
}
