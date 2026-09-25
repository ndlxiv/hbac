import { friendlyError, type BillAction, type UnpaidDebtSummaryRow } from '@hbac/contract';
import { Bell, FileText, Loader2, Mail, Save, Settings as SettingsIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getApi } from '../../api';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useInvalidateAppData } from '../../services/queries';
import { AccountSettings } from './AccountSettings';
import { DebtReportModal } from './DebtReportModal';
import { MailSettingsPanel } from './MailSettingsPanel';
import { MembersPanel } from './MembersPanel';
import { RolesPanel } from './RolesPanel';

type ConfigMap = Record<string, string | number | boolean>;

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
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`}
      />
    </button>
  );
}

export function SettingsTab() {
  const { can } = useAuth();

  const { data: appData } = useAppData();
  const onMembersChanged = useInvalidateAppData();
  const members = appData?.members ?? [];
  const banks = appData?.banks ?? [];
  const initialSettings = appData?.settings ?? null;
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const confirm = useConfirm();
  const api = getApi();

  const [config, setConfig] = useState<ConfigMap>({});
  const [triggers, setTriggers] = useState({ autoReminder: false, adminReport: false });

  /**
   * Seed the editable copy once settings arrive. The form owns its state from
   * then on, so a background refetch cannot overwrite what someone is typing.
   */
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (seeded || !initialSettings) return;
    setConfig(initialSettings.configs.reduce<ConfigMap>((acc, cur) => ({ ...acc, [cur.key]: cur.value }), {}));
    setTriggers(initialSettings.triggers);
    setSeeded(true);
  }, [initialSettings, seeded]);

  // Per-action loading flags. A single shared `loading` used to make the Save
  // button spin whenever any unrelated control was working.
  const [saving, setSaving] = useState(false);
  const [togglingReminder, setTogglingReminder] = useState(false);
  const [togglingReport, setTogglingReport] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);
  const [billBusy, setBillBusy] = useState(false);

  const [reportData, setReportData] = useState<UnpaidDebtSummaryRow[] | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [targetBillId, setTargetBillId] = useState('');

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateSettings(config);
      toast.success('Đã lưu cài đặt!');
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi lưu: ' + friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  const toggleReminder = async (val: boolean) => {
    setTogglingReminder(true);
    try {
      await api.toggleReminderTrigger(val);
      setTriggers((p) => ({ ...p, autoReminder: val }));
      toast.success(`Đã ${val ? 'bật' : 'tắt'} nhắc nợ tự động`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi trigger: ' + friendlyError(e));
    } finally {
      setTogglingReminder(false);
    }
  };

  const toggleReport = async (val: boolean) => {
    setTogglingReport(true);
    try {
      await api.toggleApprovalReport(val);
      setTriggers((p) => ({ ...p, adminReport: val }));
      toast.success(`Đã ${val ? 'bật' : 'tắt'} báo thanh toán chờ duyệt`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error('Lỗi trigger: ' + friendlyError(e));
    } finally {
      setTogglingReport(false);
    }
  };

  const loadDebtReport = async () => {
    setLoadingReport(true);
    try {
      setReportData(await api.getUnpaidDebtSummary());
      setShowReport(true);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setLoadingReport(false);
    }
  };

  const handleBillAction = async (action: BillAction) => {
    if (!targetBillId) return toast.error('Nhập Bill ID');
    const ok = await confirm(`Xác nhận thực hiện trên Bill #${targetBillId}?`, { title: 'Thao tác Bill' });
    if (!ok) return;
    setBillBusy(true);
    try {
      const res = await api.triggerBillAction(Number(targetBillId), action);
      // success:false is a real outcome here (e.g. Unknown Action), not a throw.
      if (res.success) toast.success(res.message);
      else toast.error(res.message);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBillBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
        <SettingsIcon size={20} className="text-slate-600 dark:text-slate-300" /> Cài đặt
      </h2>

      {/* Personal account — every role sees this. */}
      <AccountSettings banks={banks} />

      {/* Each section needs its own permission; a treasurer sees the tools
          but not the mail server, a communications lead sees neither. */}
      {can('settings.manage') && (
          <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              <SettingsIcon size={16} className="text-brand-600 dark:text-brand-400" /> Cấu hình hệ thống
            </h3>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Nhắc nợ tự động</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">9h sáng hàng ngày</p>
              </div>
              <Toggle
                on={triggers.autoReminder}
                busy={togglingReminder}
                label="Nhắc nợ tự động"
                onToggle={() => void toggleReminder(!triggers.autoReminder)}
              />
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-navy-900">
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Báo thanh toán chờ duyệt</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">20h hàng ngày gửi cho chủ bill</p>
              </div>
              <Toggle
                on={triggers.adminReport}
                busy={togglingReport}
                label="Báo thanh toán chờ duyệt"
                onToggle={() => void toggleReport(!triggers.adminReport)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField
                label="Tên CLB"
                val={config.CLUB_NAME as string}
                onChange={(v) => setConfig({ ...config, CLUB_NAME: v })}
              />
              <TextField
                label="Ngưỡng nhắc nợ (ngày)"
                type="number"
                val={config.REMINDER_DAYS_THRESHOLD as number}
                onChange={(v) => setConfig({ ...config, REMINDER_DAYS_THRESHOLD: v })}
              />
              <TextField
                label="Số lần nhắc tối đa (0 = ∞)"
                type="number"
                val={config.MAX_REMINDERS as number}
                onChange={(v) => setConfig({ ...config, MAX_REMINDERS: v })}
              />
            </div>
            <button
              onClick={() => void handleSave()}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu cấu hình
            </button>
          </div>
      )}

      {(can('reports.view') || can('bills.approve')) && (
          <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
            <h3 className="text-sm font-bold text-slate-600 dark:text-slate-200">Công cụ quản lý</h3>
            <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
              {can('reports.view') && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-navy-700 dark:bg-navy-900">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Báo cáo nợ</p>
                  <p className="text-[11px] text-slate-400">Xem danh sách hoặc tải CSV.</p>
                </div>
                <button
                  onClick={() => void loadDebtReport()}
                  disabled={loadingReport}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60"
                >
                  {loadingReport ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} Xem báo
                  cáo
                </button>
              </div>
              )}

              {can('bills.approve') && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-navy-700 dark:bg-navy-900">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Thao tác trên Bill</p>
                <p className="mb-2 text-[11px] text-slate-400">
                  Nhập ID Bill rồi gửi lại mail hoặc nhắc người chưa trả.
                </p>
                <label htmlFor="set-billid" className="sr-only">
                  ID Bill
                </label>
                <input
                  id="set-billid"
                  type="number"
                  placeholder="ID Bill"
                  value={targetBillId}
                  onChange={(e) => setTargetBillId(e.target.value)}
                  className="mb-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-brand-500 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-100"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => void handleBillAction('RESEND_ALL')}
                    disabled={billBusy}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-blue-100 px-3 py-2 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 dark:bg-blue-500/15 dark:text-blue-300"
                  >
                    <Mail size={14} /> Gửi lại Mail
                  </button>
                  <button
                    onClick={() => void handleBillAction('REMIND_UNPAID')}
                    disabled={billBusy}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-rose-100 px-3 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 dark:bg-rose-500/15 dark:text-rose-300"
                  >
                    <Bell size={14} /> Gửi nhắc nợ
                  </button>
                </div>
              </div>
              )}
            </div>
          </div>
      )}

      {can('settings.manage') && <MailSettingsPanel />}

      {can('members.manage') && <MembersPanel members={members} onMembersChanged={onMembersChanged} />}

      {can('roles.manage') && <RolesPanel />}

      {showReport && reportData && (
        <DebtReportModal
          rows={reportData}
          onClose={() => setShowReport(false)}
          onDownloaded={() => toast.success('Đã tải file báo cáo (.csv)')}
        />
      )}
    </div>
  );
}
