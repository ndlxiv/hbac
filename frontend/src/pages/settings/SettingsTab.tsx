import { friendlyError, type BillAction, type Permission, type UnpaidDebtSummaryRow } from '@hbac/contract';
import { Bell, FileText, Loader2, Mail, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getApi } from '../../api';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useInvalidateAppData } from '../../services/queries';
import { AccountSettings } from './AccountSettings';
import { BanksPanel } from './BanksPanel';
import { DebtReportModal } from './DebtReportModal';
import { MailSettingsPanel } from './MailSettingsPanel';
import { MembersPanel } from './MembersPanel';
import { RolesPanel } from './RolesPanel';

type TabKey = 'account' | 'system' | 'email' | 'banks' | 'tools' | 'members' | 'roles';

/** Each tab and who sees it. Account is everyone's; the rest follow permissions. */
const TABS: Array<{ key: TabKey; label: string; needs?: Permission[] }> = [
  { key: 'account', label: 'Tài khoản' },
  { key: 'system', label: 'Hệ thống', needs: ['settings.manage'] },
  { key: 'email', label: 'Email', needs: ['settings.manage'] },
  { key: 'banks', label: 'Ngân hàng', needs: ['settings.manage'] },
  { key: 'tools', label: 'Công cụ', needs: ['reports.view', 'bills.approve'] },
  { key: 'members', label: 'Thành viên', needs: ['members.manage'] },
  { key: 'roles', label: 'Vai trò', needs: ['roles.manage'] },
];

/**
 * Settings, split into tabs so each concern is one screen rather than seven
 * stacked blocks. The open tab lives in the URL (/settings?tab=email), so a
 * link can point straight at it, and each tab only loads its own data.
 */
export function SettingsTab() {
  const { can } = useAuth();
  const { data: appData } = useAppData();
  const onMembersChanged = useInvalidateAppData();
  const [params, setParams] = useSearchParams();

  const visible = TABS.filter((t) => !t.needs || t.needs.some((p) => can(p)));
  const requested = params.get('tab') as TabKey | null;
  const tab: TabKey = visible.some((t) => t.key === requested) ? requested! : 'account';

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {visible.length > 1 && (
        <div role="tablist" aria-label="Mục cài đặt" className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-navy-800">
          {visible.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setParams(t.key === 'account' ? {} : { tab: t.key }, { replace: true })}
              className={`shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                tab === t.key ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'account' && <AccountSettings banks={appData?.banks ?? []} />}
      {tab === 'system' && <SystemTab />}
      {tab === 'email' && <MailSettingsPanel />}
      {tab === 'banks' && <BanksPanel />}
      {tab === 'tools' && <ToolsTab />}
      {tab === 'members' && <MembersPanel members={appData?.members ?? []} onMembersChanged={onMembersChanged} />}
      {tab === 'roles' && <RolesPanel />}
    </div>
  );
}

type ConfigForm = { CLUB_NAME: string; REMINDER_DAYS_THRESHOLD: string; MAX_REMINDERS: string; PUBLIC_APP_URL: string };

function Toggle({ on, busy, label, onToggle }: { on: boolean; busy: boolean; label: string; onToggle: () => void }) {
  if (busy) return <Loader2 size={20} className="animate-spin text-brand-500" />;
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${on ? 'bg-brand-600' : 'bg-slate-300 dark:bg-navy-600'}`}
    >
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );
}

function SystemTab() {
  const { data: appData } = useAppData();
  const invalidate = useInvalidateAppData();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const api = getApi();
  const settings = appData?.settings ?? null;

  const [form, setForm] = useState<ConfigForm | null>(null);
  const [triggers, setTriggers] = useState({ autoReminder: false, adminReport: false });
  const [saving, setSaving] = useState(false);
  const [busyToggle, setBusyToggle] = useState<'reminder' | 'report' | null>(null);

  // Seed once; afterwards the form is the user's, so a background refetch
  // cannot overwrite what they are typing.
  useEffect(() => {
    if (form || !settings) return;
    const get = (k: string) => String(settings.configs.find((c) => c.key === k)?.value ?? '');
    setForm({
      CLUB_NAME: get('CLUB_NAME'),
      REMINDER_DAYS_THRESHOLD: get('REMINDER_DAYS_THRESHOLD'),
      MAX_REMINDERS: get('MAX_REMINDERS'),
      PUBLIC_APP_URL: get('PUBLIC_APP_URL'),
    });
    setTriggers(settings.triggers);
  }, [settings, form]);

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      await api.updateSettings(form);
      await invalidate();
      toast.success('Đã lưu cấu hình');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (which: 'reminder' | 'report', value: boolean) => {
    setBusyToggle(which);
    try {
      if (which === 'reminder') await api.toggleReminderTrigger(value);
      else await api.toggleApprovalReport(value);
      setTriggers((t) => (which === 'reminder' ? { ...t, autoReminder: value } : { ...t, adminReport: value }));
      await invalidate();
      toast.success(`Đã ${value ? 'bật' : 'tắt'} ${which === 'reminder' ? 'nhắc nợ tự động' : 'báo thanh toán chờ duyệt'}`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusyToggle(null);
    }
  };

  if (!form) return <Loader2 size={22} className="mx-auto my-8 animate-spin text-brand-500" />;

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Tác vụ tự động</h3>
        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
          <div>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Nhắc nợ tự động</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">9h sáng hằng ngày</p>
          </div>
          <Toggle on={triggers.autoReminder} busy={busyToggle === 'reminder'} label="Nhắc nợ tự động" onToggle={() => void toggle('reminder', !triggers.autoReminder)} />
        </div>
        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
          <div>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Báo thanh toán chờ duyệt</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">20h hằng ngày, gửi người ứng tiền</p>
          </div>
          <Toggle on={triggers.adminReport} busy={busyToggle === 'report'} label="Báo thanh toán chờ duyệt" onToggle={() => void toggle('report', !triggers.adminReport)} />
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Cấu hình</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField label="Tên CLB" val={form.CLUB_NAME} onChange={(v) => setForm({ ...form, CLUB_NAME: v })} />
          <TextField label="Ngưỡng nhắc nợ (ngày)" type="number" val={form.REMINDER_DAYS_THRESHOLD} onChange={(v) => setForm({ ...form, REMINDER_DAYS_THRESHOLD: v })} />
          <TextField label="Số lần nhắc tối đa (0 = không giới hạn)" type="number" val={form.MAX_REMINDERS} onChange={(v) => setForm({ ...form, MAX_REMINDERS: v })} />
        </div>
        <TextField label="Địa chỉ website (dùng cho link trong email)" val={form.PUBLIC_APP_URL} onChange={(v) => setForm({ ...form, PUBLIC_APP_URL: v })} />
        <button
          onClick={() => void save()}
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 min-h-11 py-2 text-sm font-bold text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu cấu hình
        </button>
      </div>
    </div>
  );
}

function ToolsTab() {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const api = getApi();
  const [report, setReport] = useState<UnpaidDebtSummaryRow[] | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [billId, setBillId] = useState('');
  const [billBusy, setBillBusy] = useState(false);

  const openReport = async () => {
    setLoadingReport(true);
    try {
      setReport(await api.getUnpaidDebtSummary());
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setLoadingReport(false);
    }
  };

  const billAction = async (action: BillAction) => {
    const id = Number(billId);
    if (!Number.isInteger(id) || id <= 0) return toast.error('Nhập mã bill là một số');
    const label = action === 'RESEND_ALL' ? 'gửi lại email thông báo' : 'gửi nhắc nợ cho người chưa trả';
    const ok = await confirm(`Xác nhận ${label} của Bill #${id}?`, { title: 'Thao tác trên bill' });
    if (!ok) return;
    setBillBusy(true);
    try {
      const res = await api.triggerBillAction(id, action);
      if (res.success) toast.success(res.message);
      else toast.error(res.message);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBillBusy(false);
    }
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
      {can('reports.view') && (
        <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Báo cáo nợ</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Số tiền mỗi người còn nợ, xem hoặc tải CSV.</p>
          <button
            onClick={() => void openReport()}
            disabled={loadingReport}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 min-h-11 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {loadingReport ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />} Xem báo cáo
          </button>
        </div>
      )}
      {can('bills.approve') && (
        <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Thao tác trên bill</h3>
          <TextField label="Mã bill" type="number" val={billId} onChange={setBillId} />
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => void billAction('RESEND_ALL')}
              disabled={billBusy}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-brand-50 py-2.5 text-xs font-bold text-brand-700 hover:bg-brand-100 disabled:opacity-60 dark:bg-brand-500/15 dark:text-brand-300"
            >
              <Mail size={14} /> Gửi lại email
            </button>
            <button
              onClick={() => void billAction('REMIND_UNPAID')}
              disabled={billBusy}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-50 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:bg-rose-500/15 dark:text-rose-300"
            >
              <Bell size={14} /> Gửi nhắc nợ
            </button>
          </div>
        </div>
      )}
      {report && <DebtReportModal rows={report} onClose={() => setReport(null)} onDownloaded={() => toast.success('Đã tải file báo cáo (.csv)')} />}
    </div>
  );
}
