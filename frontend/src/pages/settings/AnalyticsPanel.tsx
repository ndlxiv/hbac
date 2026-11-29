import { EXPORT_TABLES, PERIOD_KIND_LABEL, PERIOD_KINDS, friendlyError, periodProblem, type ExportKey, type Period, type PeriodInput, type PeriodKind } from '@hbac/contract';
import { Copy, KeyRound, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { MoreMenu } from '../../components/ui/MoreMenu';
import * as ui from '../../components/ui/styles';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import {
  useBuildExport, useCreateExportKey, useDeletePeriod, useExportKeys, useExportStatus, usePeriods, useRevokeExportKey, useSavePeriod,
} from '../../services/analytics-queries';
import { SettingsCard, SettingsRow } from './settings-ui';
import { TABLE_ABOUT, METRICS, dayText, kb, when } from './analytics-text';
import { Select } from '../../components/ui/Select';

/**
 * Cài đặt → Dữ liệu phân tích (Plan U, parts 2 and 3): the periods the club declares, the keys that read the
 * exported tables, the tables themselves and how to open them in Power BI or Looker Studio. analytics.manage.
 */
export function AnalyticsPanel() {
  return (
    <>
      <ExportCard />
      <KeysCard />
      <PeriodsCard />
      <GuideCard />
    </>
  );
}

function useCopy() {
  const toast = useToast();
  return (text: string, done = 'Đã chép') => void navigator.clipboard?.writeText(text).then(() => toast.success(done), () => toast.error('Không chép được, hãy chọn và chép bằng tay'));
}

const tableUrl = (table: string, key = 'KHOÁ') => `${window.location.origin}/api/export/${table}.csv?key=${key}`;

function ExportCard() {
  const { data, isPending } = useExportStatus();
  const build = useBuildExport();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const copy = useCopy();
  const rows = new Map((data?.tables ?? []).map((t) => [t.table, t]));
  const run = async () => {
    try {
      const s = await build.mutateAsync();
      toast.success(`Đã dựng ${s.tables.length} bảng`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  return (
    <SettingsCard label="Bảng dữ liệu">
      <SettingsRow label="Bảng dữ liệu" hint="Mỗi đêm sau 0 giờ, hệ thống dựng lại các bảng từ dữ liệu của CLB. Giờ là giờ Việt Nam. Không bảng nào có email, số điện thoại, số tài khoản hay mật khẩu.">
        <div className="flex flex-wrap items-center gap-3 lg:justify-end">
          <span className="text-sm text-slate-600 dark:text-slate-300" data-testid="export-built">
            {isPending ? 'Đang tải' : data?.builtAt ? `Dựng lúc ${when(data.builtAt)}` : 'Chưa dựng lần nào'}
          </span>
          <button type="button" onClick={() => void run()} disabled={build.isPending} className={ui.button.secondarySm}>
            {build.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <RefreshCw size={16} aria-hidden />} Dựng lại ngay
          </button>
        </div>
      </SettingsRow>
      <ul className="divide-y divide-slate-100 dark:divide-navy-700" aria-label="Các bảng">
        {EXPORT_TABLES.map((t) => {
          const r = rows.get(t);
          return (
            <li key={t} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">{t}</p>
                <p className="text-[13px] text-slate-500 dark:text-slate-400">{TABLE_ABOUT[t]}</p>
              </div>
              <span className="text-[13px] tabular-nums text-slate-600 dark:text-slate-300">{r ? `${r.rows.toLocaleString('vi-VN')} dòng, ${kb(r.bytes)}` : ''}</span>
              <button type="button" onClick={() => copy(tableUrl(t), 'Đã chép địa chỉ, thay KHOÁ bằng khoá của bạn')} className={ui.iconButton} aria-label={`Chép địa chỉ bảng ${t}`}>
                <Copy size={16} aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </SettingsCard>
  );
}

function KeysCard() {
  const { data: keys, isPending } = useExportKeys();
  const create = useCreateExportKey();
  const revoke = useRevokeExportKey();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const copy = useCopy();
  const [name, setName] = useState('');
  const [secret, setSecret] = useState<string | null>(null);

  const make = async () => {
    try {
      const r = await create.mutateAsync(name.trim());
      setSecret(r.secret);
      setName('');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  const drop = async (k: ExportKey) => {
    if (!(await confirm(`Thu hồi khoá "${k.name}"? Báo cáo nào đang dùng khoá này sẽ không đọc được dữ liệu nữa.`, { title: 'Thu hồi khoá', danger: true, confirmText: 'Thu hồi' }))) return;
    try {
      await revoke.mutateAsync(k.id);
      toast.success('Đã thu hồi khoá');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <SettingsCard label="Khoá đọc dữ liệu">
      <SettingsRow label="Tạo khoá" htmlFor="export-key-name" hint="Mỗi người, mỗi báo cáo một khoá, để thu hồi riêng được. Khoá dùng được một năm, và thôi dùng được khi người tạo mất quyền này.">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="export-key-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Power BI của Ban Chủ nhiệm" className={ui.field} />
          <button type="button" onClick={() => void make()} disabled={!name.trim() || create.isPending} className={`${ui.button.primary} shrink-0`}>
            {create.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <KeyRound size={16} aria-hidden />} Tạo khoá
          </button>
        </div>
      </SettingsRow>
      {secret && (
        <div role="status" className="mx-4 my-4 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:mx-6 dark:border-amber-500/30 dark:bg-amber-500/10" data-testid="export-key-secret">
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">Chép khoá này ngay. Hệ thống chỉ hiện một lần.</p>
          <div className="mt-2 flex gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-800 dark:bg-navy-900 dark:text-slate-100">{secret}</code>
            <button type="button" onClick={() => copy(secret, 'Đã chép khoá')} className={ui.iconButton} aria-label="Chép khoá">
              <Copy size={16} aria-hidden />
            </button>
          </div>
          <p className="mt-2 text-[13px] text-amber-800 dark:text-amber-200">
            Địa chỉ một bảng: <span className="break-all font-mono">{tableUrl('fact_attendance', secret)}</span>
          </p>
          <button type="button" onClick={() => setSecret(null)} className={`${ui.button.secondarySm} mt-3`}>Đã chép, ẩn khoá</button>
        </div>
      )}
      {isPending ? (
        <p className="px-4 py-4 text-sm text-slate-500 sm:px-6 dark:text-slate-400">Đang tải danh sách khoá</p>
      ) : (keys ?? []).length === 0 ? (
        <p className="px-4 py-4 text-sm text-slate-500 sm:px-6 dark:text-slate-400">Chưa có khoá nào.</p>
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-navy-700 dark:border-navy-700" aria-label="Các khoá">
          {(keys ?? []).map((k) => (
            <li key={k.id} className="flex items-center gap-3 px-4 py-3 sm:px-6" data-testid="export-key-row">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {k.name} {k.revokedAt && <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">Đã thu hồi</span>}
                </p>
                <p className="text-[13px] text-slate-500 dark:text-slate-400">
                  {k.memberName}, tạo {dayText(k.createdAt)}, hết hạn {dayText(k.expiresAt)}, {k.lastUsedAt ? `dùng lần cuối ${when(k.lastUsedAt)}` : 'chưa dùng'}
                </p>
              </div>
              {!k.revokedAt && <MoreMenu label={`Thao tác với khoá ${k.name}`} items={[{ label: 'Thu hồi khoá', icon: Trash2, danger: true, onClick: () => void drop(k) }]} />}
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

const EMPTY: PeriodInput = { name: '', kind: 'term', startsOn: '', endsOn: '' };

function PeriodsCard() {
  const { data: periods, isPending } = usePeriods();
  const save = useSavePeriod();
  const del = useDeletePeriod();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const [editing, setEditing] = useState<{ id: number | null; data: PeriodInput } | null>(null);

  const submit = async () => {
    if (!editing) return;
    const problem = periodProblem(editing.data);
    if (problem) return toast.error(problem);
    try {
      await save.mutateAsync(editing);
      toast.success(editing.id ? 'Đã lưu kỳ' : 'Đã thêm kỳ');
      setEditing(null);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  const remove = async (p: Period) => {
    if (!(await confirm(`Xoá kỳ "${p.name}"? Báo cáo lọc theo kỳ này sẽ không còn thấy nó từ lần dựng sau.`, { title: 'Xoá kỳ', danger: true, confirmText: 'Xoá' }))) return;
    try {
      await del.mutateAsync(p.id);
      toast.success('Đã xoá kỳ');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  const set = (patch: Partial<PeriodInput>) => setEditing((e) => (e ? { ...e, data: { ...e.data, ...patch } } : e));

  return (
    <SettingsCard label="Kỳ thời gian">
      <SettingsRow label="Kỳ thời gian" hint="Năm học, học kỳ, đợt tuyển, mùa thi, sự kiện lớn. Các kỳ được chồng lên nhau; báo cáo lọc và so sánh theo kỳ.">
        <div className="lg:text-right">
          <button type="button" onClick={() => setEditing({ id: null, data: EMPTY })} className={ui.button.secondarySm} disabled={!!editing}>
            <Plus size={16} aria-hidden /> Thêm kỳ
          </button>
        </div>
      </SettingsRow>
      {editing && (
        <div className="grid gap-3 border-b border-slate-100 bg-slate-50 px-4 py-4 sm:grid-cols-2 sm:px-6 dark:border-navy-700 dark:bg-navy-900/40" data-testid="period-form">
          <div>
            <label htmlFor="period-name" className={ui.label}>Tên kỳ</label>
            <input id="period-name" value={editing.data.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} placeholder="Học kỳ 1, 2026 đến 2027" className={ui.field} />
          </div>
          <div>
            <label htmlFor="period-kind" className={ui.label}>Loại</label>
            <Select id="period-kind" value={editing.data.kind} onChange={(e) => set({ kind: e.target.value as PeriodKind })} className={ui.field}>
              {PERIOD_KINDS.map((k) => <option key={k} value={k}>{PERIOD_KIND_LABEL[k]}</option>)}
            </Select>
          </div>
          <div>
            <label htmlFor="period-start" className={ui.label}>Từ ngày</label>
            <input id="period-start" type="date" value={editing.data.startsOn} onChange={(e) => set({ startsOn: e.target.value })} className={ui.field} />
          </div>
          <div>
            <label htmlFor="period-end" className={ui.label}>Đến ngày</label>
            <input id="period-end" type="date" value={editing.data.endsOn} min={editing.data.startsOn || undefined} onChange={(e) => set({ endsOn: e.target.value })} className={ui.field} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={() => setEditing(null)} className={ui.button.secondary}>Huỷ</button>
            <button type="button" onClick={() => void submit()} disabled={save.isPending} className={ui.button.primary}>
              {save.isPending && <Loader2 size={16} className="animate-spin" aria-hidden />} {editing.id ? 'Lưu kỳ' : 'Thêm kỳ'}
            </button>
          </div>
        </div>
      )}
      {isPending ? (
        <p className="px-4 py-4 text-sm text-slate-500 sm:px-6 dark:text-slate-400">Đang tải các kỳ</p>
      ) : (periods ?? []).length === 0 ? (
        <p className="px-4 py-4 text-sm text-slate-500 sm:px-6 dark:text-slate-400">Chưa khai báo kỳ nào.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-navy-700" aria-label="Các kỳ">
          {(periods ?? []).map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-6" data-testid="period-row">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.name}</p>
                <p className="text-[13px] text-slate-500 dark:text-slate-400">{PERIOD_KIND_LABEL[p.kind]}, {dayText(p.startsOn)} đến {dayText(p.endsOn)}</p>
              </div>
              <MoreMenu
                label={`Thao tác với kỳ ${p.name}`}
                items={[
                  { label: 'Sửa kỳ', icon: Pencil, onClick: () => setEditing({ id: p.id, data: { name: p.name, kind: p.kind, startsOn: p.startsOn, endsOn: p.endsOn } }) },
                  { label: 'Xoá kỳ', icon: Trash2, danger: true, onClick: () => void remove(p) },
                ]}
              />
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

function GuideCard() {
  return (
    <SettingsCard label="Cách dùng">
      <SettingsRow label="Power BI" align="start" hint="Power BI Desktop, mỗi bảng một nguồn.">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-200">
          <li>Lấy dữ liệu, chọn Web.</li>
          <li>Dán địa chỉ của bảng (nút chép ở trên), thay KHOÁ bằng khoá của bạn.</li>
          <li>Lặp lại cho các bảng cần dùng, rồi nối chúng theo các cột id (member_id, event_id, team_id, date).</li>
          <li>Đặt làm mới theo lịch mỗi ngày một lần, sau 1 giờ sáng.</li>
        </ol>
      </SettingsRow>
      <SettingsRow label="Looker Studio" align="start" hint="Qua một Google Sheet đọc thẳng các bảng.">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-200">
          <li>Tạo Google Sheet, mỗi bảng một trang tính.</li>
          <li>
            Ở ô A1 mỗi trang: <code className="break-all font-mono text-xs">=IMPORTDATA("địa chỉ của bảng")</code>
          </li>
          <li>Trong Looker Studio, thêm nguồn Google Sheets và chọn từng trang tính.</li>
          <li>Không chia sẻ Sheet đó ra ngoài: ai mở được nó là đọc được dữ liệu.</li>
        </ol>
      </SettingsRow>
      <SettingsRow label="Từ điển chỉ số" align="start" hint="Cách tính để mọi báo cáo ra cùng một con số.">
        <dl className="space-y-2 text-sm">
          {METRICS.map(([name, how]) => (
            <div key={name}>
              <dt className="font-semibold text-slate-900 dark:text-slate-100">{name}</dt>
              <dd className="text-slate-600 dark:text-slate-300">{how}</dd>
            </div>
          ))}
        </dl>
      </SettingsRow>
    </SettingsCard>
  );
}
