import { friendlyError, TEMP_GRANT_DAYS, TEMP_GRANT_LABEL, TEMP_GRANT_PERMISSION, type TempGrant, type TempGrantKind } from '@hbac/contract';
import { FileText, Loader2, Mail, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useGrantTemp, useRevokeTemp, useTempGrants } from '../../services/queries';

const KINDS: readonly TempGrantKind[] = ['post', 'campaign'];
const ICON = { post: FileText, campaign: Mail } as const;
const STATE_LABEL: Record<TempGrant['state'], string> = { open: 'Đang mở', used: 'Đã dùng', expired: 'Hết hạn', revoked: 'Đã thu hồi' };
const day = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

/**
 * Cài đặt → Cấp tạm (Plan DG C, 29/11/2026): a lead lets one member of their Ban write and publish one article, or send
 * one campaign without approval; a holder of members.manage lends to anyone. Each grant ends once used, after
 * TEMP_GRANT_DAYS days unused, or when taken back here.
 */
export function GrantsPanel() {
  const { can, member } = useAuth();
  const { data: appData } = useAppData();
  const { data, isPending } = useTempGrants();
  const grant = useGrantTemp();
  const revoke = useRevokeTemp();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const [busy, setBusy] = useState<string | null>(null);
  const kinds = KINDS.filter((k) => can(TEMP_GRANT_PERMISSION[k]));
  const all = can('members.manage');

  // Who may be lent to: current members of the lender's Ban, or everyone with members.manage; never oneself.
  const people = useMemo(
    () =>
      (appData?.members ?? [])
        .filter((m) => m.active && m.status === 'active' && m.memberId !== member?.memberId && (all || (member?.teamId != null && m.teamId === member.teamId)))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')),
    [appData?.members, all, member?.memberId, member?.teamId],
  );
  const open = (memberId: string, kind: TempGrantKind) => data?.grants.find((g) => g.memberId === memberId && g.kind === kind && g.state === 'open');

  const give = async (memberId: string, name: string, kind: TempGrantKind) => {
    if (!(await confirm(`${name} được ${TEMP_GRANT_LABEL[kind].toLowerCase()} trong ${TEMP_GRANT_DAYS} ngày; dùng xong thì quyền tự thu hồi.`, { title: `Cấp tạm: ${TEMP_GRANT_LABEL[kind]}`, confirmText: 'Cấp' }))) return;
    setBusy(`${memberId}:${kind}`);
    try {
      await grant.mutateAsync({ memberId, kind });
      toast.success(`Đã cấp cho ${name}. Họ nhận thông báo ngay.`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };
  const takeBack = async (g: TempGrant) => {
    if (!(await confirm(`Thu hồi lượt "${TEMP_GRANT_LABEL[g.kind]}" của ${g.memberName}?`, { title: 'Thu hồi', danger: true, confirmText: 'Thu hồi' }))) return;
    setBusy(`r:${g.id}`);
    try {
      await revoke.mutateAsync(g.id);
      toast.success('Đã thu hồi');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  if (isPending) return <Spinner />;
  if (!all && member?.teamId == null) {
    return <p className="text-sm text-slate-600 dark:text-slate-300">Bạn chưa ở Ban nào, nên chưa cấp tạm được cho ai.</p>;
  }
  const history = (data?.grants ?? []).filter((g) => g.state !== 'open').slice(0, 20);

  return (
    <div className="space-y-6" data-testid="grants-panel">
      <section className={`${ui.card} !p-0`}>
        <h3 className="border-b border-slate-100 px-5 py-3 text-sm font-bold text-slate-800 dark:border-navy-700 dark:text-slate-100">{all ? 'Mọi thành viên' : 'Thành viên trong Ban của bạn'}</h3>
        {people.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Chưa có ai để cấp.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-navy-700">
            {people.map((m) => (
              <li key={m.memberId} className="flex flex-wrap items-center gap-3 px-5 py-2.5" data-testid="grant-row">
                <Avatar name={m.fullName} url={m.avatarUrl} className="h-8 w-8 text-xs" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{m.fullName}</span>
                <span className="flex flex-wrap gap-2">
                  {kinds.map((k) => {
                    const g = open(m.memberId, k);
                    const Icon = ICON[k];
                    return g ? (
                      <button key={k} type="button" onClick={() => void takeBack(g)} disabled={busy !== null} className={ui.button.secondarySm} title={`Đến ${day(g.expiresAt)}`}>
                        {busy === `r:${g.id}` ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Undo2 size={15} aria-hidden />} Thu hồi {TEMP_GRANT_LABEL[k].toLowerCase()}
                      </button>
                    ) : (
                      <button key={k} type="button" onClick={() => void give(m.memberId, m.fullName, k)} disabled={busy !== null} className={ui.button.secondarySm}>
                        {busy === `${m.memberId}:${k}` ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Icon size={15} aria-hidden />} {TEMP_GRANT_LABEL[k]}
                      </button>
                    );
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {history.length > 0 && (
        <section className={`${ui.card} !p-0`}>
          <h3 className="border-b border-slate-100 px-5 py-3 text-sm font-bold text-slate-800 dark:border-navy-700 dark:text-slate-100">Gần đây</h3>
          <ul className="divide-y divide-slate-100 dark:divide-navy-700">
            {history.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100"><b>{g.memberName}</b>: {TEMP_GRANT_LABEL[g.kind]}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{STATE_LABEL[g.state]}, cấp bởi {g.grantedByName} lúc {day(g.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
