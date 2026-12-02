import { instantMailKinds, MAIL_GROUP_LABEL, MAIL_GROUPS, MAILABLE_KINDS, type MailGroup, type NotificationKind, type Settings } from '@hbac/contract';
import * as ui from '../../components/ui/styles';
import { Switch } from '../../components/ui/Switch';
import { SettingsCard, SettingsRow } from './settings-ui';
import { kindRow } from './mail-kinds';
import { useMailedKinds } from './use-mailed-kinds';

const INSTANT = new Set<NotificationKind>(instantMailKinds());
const kindsOf = (g: MailGroup) =>
  (Object.entries(MAILABLE_KINDS) as Array<[NotificationKind, { group: MailGroup; label: string }]>).filter(([k, v]) => v.group === g && INSTANT.has(k));

/**
 * Which notifications also go by mail (Plan CL 3), the club's choice; in Cài đặt → Thông báo tự động since Plan DN,
 * one row and switch per kind, saved as pressed. The kinds a reminder raises (a task or an event coming due) are not here:
 * their switch is on the reminder's row, so no kind is set in two places. An announcement goes by mail when its sender ticks
 * "Gửi kèm email", so it is not here either.
 */
export function MailKindsPanel({ settings }: { settings: Settings }) {
  const { chosen, toggle, reset, isDefault, saving } = useMailedKinds(settings);
  return (
    <div className={ui.stack} data-testid="mail-kinds">
      <p className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">
        Mail đi cùng lúc có thông báo. Thành viên vẫn tự tắt được từng nhóm trong Cài đặt, Thông báo qua mail.
      </p>
      {MAIL_GROUPS.filter((g) => kindsOf(g).length).map((g) => (
        <SettingsCard key={g} label={`Gửi kèm mail: ${MAIL_GROUP_LABEL[g].title}`} title={`Gửi kèm mail: ${MAIL_GROUP_LABEL[g].title}`}>
          {kindsOf(g).map(([k, v]) => {
            const row = kindRow(v.label);
            return (
              <SettingsRow key={k} label={row.title} hint={row.hint} end>
                <Switch on={chosen.includes(k)} label={`Gửi kèm mail: ${row.title}`} disabled={saving} onChange={(on) => toggle(k, row.title, on)} />
              </SettingsRow>
            );
          })}
        </SettingsCard>
      ))}
      <SettingsCard label="Mặc định">
        <SettingsRow label="Mặc định của CLB" hint={isDefault ? 'Đang dùng các loại CLB chọn sẵn.' : 'Bật lại các loại CLB chọn sẵn, tắt các loại khác.'} end>
          <button type="button" disabled={isDefault || saving} onClick={reset} className={ui.button.secondarySm} data-testid="mail-kinds-default">
            {isDefault ? 'Đang dùng' : 'Về mặc định'}
          </button>
        </SettingsRow>
      </SettingsCard>
    </div>
  );
}
