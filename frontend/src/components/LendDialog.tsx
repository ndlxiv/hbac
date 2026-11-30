import { friendlyError, TEMP_GRANT_DAYS, TEMP_GRANT_LABEL, TEMP_GRANT_PERMISSION, type TempGrant, type TempGrantKind } from '@hbac/contract';
import { FileText, Loader2, Mail, Search, Undo2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAuth } from '../contexts/auth';
import { useConfirm } from '../contexts/confirm';
import { useToast } from '../contexts/toast';
import { useAuthGuard } from '../hooks/use-auth-guard';
import { filterLendPeople, openGrantOf, openGrants, recentGrants } from '../lib/lend-list';
import { useAppData, useGrantTemp, useRevokeTemp, useTempGrants } from '../services/queries';
import { Avatar } from './ui/Avatar';
import { FilterPills } from './ui/FilterPills';
import { Modal } from './ui/Modal';
import { Spinner } from './ui/Spinner';
import * as ui from './ui/styles';

const ICON = { post: FileText, campaign: Mail } as const;
const STATE_LABEL: Record<TempGrant['state'], string> = { open: 'Đang mở', used: 'Đã dùng', expired: 'Hết hạn', revoked: 'Đã thu hồi' };
const day = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

type View = 'all' | 'open' | 'recent';

/**
 * The lend list (Plan DI B): search without accents, the grants still open on top to take back fast, then the people
 * who may be lent to (one's Ban, or everyone with members.manage; never oneself). Used by the dialog on Bài viết and
 * Gửi mail (one kind) and by Cài đặt → Cấp tạm (both kinds, with its Đang mở / Gần đây filter).
 */
export function LendBody({ kinds, withFilter = false }: { kinds: readonly TempGrantKind[]; withFilter?: boolean }) {
  const { can, member } = useAuth();
  const { data: appData } = useAppData();
  const { data, isPending } = useTempGrants();
  const grant = useGrantTemp();
  const revoke = useRevokeTemp();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [view, setView] = useState<View>('all');
  const allowedKey = kinds.filter((k) => can(TEMP_GRANT_PERMISSION[k])).join(',');
  const allowed = useMemo(() => (allowedKey ? (allowedKey.split(',') as TempGrantKind[]) : []), [allowedKey]);
  const everyone = can('members.manage');

  const people = useMemo(() => {
    const teamName = new Map((appData?.teams ?? []).map((t) => [t.id, t.name]));
    const list = (appData?.members ?? [])
      .filter((m) => m.active && m.status === 'active' && m.memberId !== member?.memberId && (everyone || (member?.teamId != null && m.teamId === member.teamId)))
      .map((m) => ({ ...m, teamName: m.teamId != null ? teamName.get(m.teamId) ?? null : null }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
    return filterLendPeople(list, q);
  }, [appData?.members, appData?.teams, everyone, member?.memberId, member?.teamId, q]);

  const grants = useMemo(() => data?.grants ?? [], [data?.grants]);
  const open = useMemo(() => openGrants(grants, allowed, q), [grants, allowed, q]);
  const recent = useMemo(() => recentGrants(grants, allowed, q), [grants, allowed, q]);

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
  if (!everyone && member?.teamId == null) {
    return <p className="text-sm text-slate-600 dark:text-slate-300">Bạn chưa ở Ban nào, nên chưa cấp tạm được cho ai.</p>;
  }

  const revokeButton = (g: TempGrant, label: string) => (
    <button type="button" onClick={() => void takeBack(g)} disabled={busy !== null} className={ui.button.secondarySm} title={`Đến ${day(g.expiresAt)}`}>
      {busy === `r:${g.id}` ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Undo2 size={15} aria-hidden />} {label}
    </button>
  );
  const heading = 'border-b border-slate-100 px-5 py-3 text-sm font-bold text-slate-800 dark:border-navy-700 dark:text-slate-100';
  const showOpen = view !== 'recent' && open.length > 0;
  const showPeople = view === 'all';
  const showRecent = view !== 'open' && recent.length > 0;

  return (
    <div className="space-y-4" data-testid="grants-panel">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm người" aria-label="Tìm người" enterKeyHint="search" className={`${ui.field} pl-9`} data-testid="lend-search" />
      </div>
      {withFilter && (
        <FilterPills<View>
          label="Lọc lượt cấp"
          value={view}
          onChange={setView}
          items={[
            { key: 'all', label: 'Tất cả' },
            { key: 'open', label: 'Đang mở', count: grants.filter((g) => g.state === 'open' && allowed.includes(g.kind)).length },
            { key: 'recent', label: 'Gần đây' },
          ]}
        />
      )}

      {showOpen && (
        <section className={`${ui.card} !p-0`} data-testid="lend-open">
          <h3 className={heading}>Đang mở</h3>
          <ul className="divide-y divide-slate-100 dark:divide-navy-700">
            {open.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5" data-testid="lend-open-row">
                <span className="min-w-0 flex-1 text-sm text-slate-800 dark:text-slate-100">
                  <b className="font-semibold">{g.memberName}</b>
                  {allowed.length > 1 && <span>: {TEMP_GRANT_LABEL[g.kind]}</span>}
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Đến {day(g.expiresAt)}</span>
                </span>
                {revokeButton(g, 'Thu hồi')}
              </li>
            ))}
          </ul>
        </section>
      )}

      {showPeople && (
        <section className={`${ui.card} !p-0`}>
          <h3 className={heading}>{everyone ? 'Mọi thành viên' : 'Thành viên trong Ban của bạn'}</h3>
          {people.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">{q.trim() ? 'Không có ai khớp.' : 'Chưa có ai để cấp.'}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-navy-700">
              {people.map((m) => (
                <li key={m.memberId} className="flex flex-wrap items-center gap-3 px-5 py-2.5" data-testid="grant-row">
                  <Avatar name={m.fullName} url={m.avatarUrl} className="h-8 w-8 text-xs" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-semibold text-slate-800 dark:text-slate-100">{m.fullName}</span>
                    {m.teamName && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{m.teamName}</span>}
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {allowed.map((k) => {
                      const g = openGrantOf(grants, m.memberId, k);
                      const Icon = ICON[k];
                      return g ? (
                        <span key={k}>{revokeButton(g, `Thu hồi ${TEMP_GRANT_LABEL[k].toLowerCase()}`)}</span>
                      ) : (
                        <button key={k} type="button" onClick={() => void give(m.memberId, m.fullName, k)} disabled={busy !== null} className={ui.button.secondarySm}>
                          {busy === `${m.memberId}:${k}` ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Icon size={15} aria-hidden />} {allowed.length > 1 ? TEMP_GRANT_LABEL[k] : 'Cấp'}
                        </button>
                      );
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {showRecent && (
        <section className={`${ui.card} !p-0`}>
          <h3 className={heading}>Gần đây</h3>
          <ul className="divide-y divide-slate-100 dark:divide-navy-700">
            {recent.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100"><b>{g.memberName}</b>: {TEMP_GRANT_LABEL[g.kind]}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{STATE_LABEL[g.state]}, cấp bởi {g.grantedByName} lúc {day(g.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {view === 'recent' && recent.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có lượt nào.</p>}
      {view === 'open' && open.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Không có lượt nào đang mở.</p>}
    </div>
  );
}

/** "Cấp tạm" over Bài viết or Gửi mail, for that screen's one kind. */
export function LendDialog({ kind, onClose }: { kind: TempGrantKind; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} size="list" label={`Cấp tạm: ${TEMP_GRANT_LABEL[kind]}`}>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Cấp tạm: {TEMP_GRANT_LABEL[kind]}</h3>
        <button type="button" onClick={onClose} aria-label="Đóng" className={ui.iconButton}><X size={18} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <LendBody kinds={[kind]} />
      </div>
    </Modal>
  );
}
