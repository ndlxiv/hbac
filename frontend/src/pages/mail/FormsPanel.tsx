import { friendlyError, starterMailHtml, type MailForm, type MailFormInput, type MailTemplate, type SheetCheck } from '@hbac/contract';
import { Modal } from '../../components/ui/Modal';
import { AlertTriangle, CheckCircle2, Copy, Loader2, Pencil, Plus, RefreshCw, RotateCcw, Sheet, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { MoreMenu } from '../../components/ui/MoreMenu';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAccountDialog } from '../../hooks/use-account-dialog';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCheckSheet, useGoogleStatus, useMailFormAction, useMailFormFailures, useMailForms, useMailTemplates } from '../../services/mail-queries';
import { Spinner } from '../../components/ui/Spinner';
import { useAppData } from '../../services/queries';
import { HtmlBodyEditor, useHtmlOnly } from './MailBodyHtml';

const when = (iso: string | null) => {
  const m = iso && /^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  return m ? `${m[2]}/${m[1]} ${m[3]}:${m[4]}` : 'chưa đọc';
};

/** How to connect Google, or the address to share each Sheet with. */
export function GoogleBanner() {
  const { data } = useGoogleStatus();
  const { can } = useAuth();
  const settingsDialog = useAccountDialog();
  const toast = useToast();
  if (!data) return null;
  if (!data.configured) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" role="status">
        <AlertTriangle size={18} className="shrink-0" />
        <p className="min-w-0 flex-1">
          Chưa kết nối Google nên chưa đọc được Google Sheet.{can('settings.manage') ? '' : ' Nhờ quản trị viên cài ở Cài đặt → Google.'}
        </p>
        {/* Plan AF: set up on the web, one click away for whoever may. */}
        {can('settings.manage') && <Link {...settingsDialog.link('google')} className={ui.button.primarySm}>Kết nối Google</Link>}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-navy-900 dark:text-slate-300">
      <Sheet size={16} className="shrink-0 text-emerald-700 dark:text-emerald-400" />
      <span>Chia sẻ Sheet (quyền Xem) cho</span>
      <code className="rounded bg-white px-1.5 py-0.5 text-xs dark:bg-navy-800">{data.serviceEmail}</code>
      <button type="button" className={ui.iconButton} aria-label="Chép email" title="Chép email"
        onClick={() => void navigator.clipboard?.writeText(data.serviceEmail).then(() => toast.success('Đã chép email'))}>
        <Copy size={14} />
      </button>
    </div>
  );
}

const EMPTY: MailFormInput = {
  name: '', sheetUrl: '', emailColumn: '', nameColumn: '', confirmEnabled: true, confirmSubject: '', confirmBody: '', confirmFormat: 'html', notifyEmails: [], enabled: true, dailyCap: 200,
};

function FormDialog({ form, onClose }: { form: MailForm | null; onClose: () => void }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const check = useCheckSheet();
  const save = useMailFormAction();
  const club = useAppData().data?.settings.configs.find((x) => x.key === 'CLUB_NAME')?.value?.toString() || 'HBAC';
  // A new form's confirmation starts in HTML from the club's frame (Plan AY); an existing one keeps its own way.
  const [f, setF] = useState<MailFormInput>(form ? { ...form } : { ...EMPTY, confirmBody: starterMailHtml(club) });
  const [notify, setNotify] = useState((form?.notifyEmails ?? []).join(', '));
  const [sheet, setSheet] = useState<SheetCheck | null>(null);
  const set = (patch: Partial<MailFormInput>) => setF((x) => ({ ...x, ...patch }));
  // An old Markdown confirmation, or a Markdown template picked as one, is written out in HTML (Plan AZ).
  const converting = useHtmlOnly(f.confirmFormat, f.confirmBody, undefined, (html) => set({ confirmBody: html, confirmFormat: 'html' }));
  const columns = sheet?.columns ?? (form ? [form.emailColumn, form.nameColumn].filter(Boolean) : []);

  const runCheck = async () => {
    try {
      const r = await check.mutateAsync(f.sheetUrl);
      setSheet(r);
      if (!f.emailColumn) set({ emailColumn: r.emailColumn });
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  // The club's templates (Plan AM, kept in Mẫu mail) as starting points for the confirmation.
  const { data: templates } = useMailTemplates();
  const preset = (t: MailTemplate) => set({ confirmSubject: t.subject, confirmBody: t.body, confirmFormat: t.format });

  const submit = async () => {
    const data = { ...f, notifyEmails: notify.split(/[,;\s]+/).filter(Boolean) };
    try {
      if (form) await save.mutateAsync({ action: 'update', id: form.id, data });
      else await save.mutateAsync({ action: 'create', data });
      toast.success(form ? 'Đã lưu form' : 'Đã thêm form: chỉ lượt điền mới được gửi mail');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <Modal open onClose={onClose} label={form ? 'Sửa form' : 'Thêm form'} className="max-w-2xl modal-sheet max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none">
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }}
        className="flex max-h-[92vh] flex-col overflow-hidden">
        <h3 className="border-b border-slate-100 px-5 py-4 text-base font-bold text-slate-800 dark:border-navy-700 dark:text-slate-100">{form ? 'Sửa form tự động' : 'Thêm form tự động'}</h3>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div>
            <label htmlFor="form-name" className={ui.label}>Tên (chỉ ban quản lý thấy)</label>
            <input id="form-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ví dụ: Đăng ký HBAAC 2026" className={ui.field} />
          </div>
          <div>
            <label htmlFor="form-sheet" className={ui.label}>Liên kết Google Sheet chứa câu trả lời</label>
            <div className="flex gap-2">
              <input id="form-sheet" value={f.sheetUrl} onChange={(e) => { set({ sheetUrl: e.target.value }); setSheet(null); }} placeholder="https://docs.google.com/spreadsheets/d/…" className={ui.field} />
              <button type="button" onClick={() => void runCheck()} disabled={!f.sheetUrl || check.isPending} className={`${ui.button.secondary} shrink-0`}>
                {check.isPending ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Kiểm tra
              </button>
            </div>
            {sheet && (
              <p className="mt-1 flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400" data-testid="sheet-check">
                <CheckCircle2 size={13} /> Đọc được "{sheet.title}": {sheet.columns.length} cột, {sheet.answers} câu trả lời có sẵn (sẽ không gửi mail cho các câu này).
              </p>
            )}
          </div>
          {columns.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="form-email-col" className={ui.label}>Cột email người điền</label>
                <select id="form-email-col" value={f.emailColumn} onChange={(e) => set({ emailColumn: e.target.value })} className={`${ui.field} pr-9`}>
                  <option value="">(không có)</option>
                  {columns.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="form-name-col" className={ui.label}>Cột tên (không bắt buộc)</label>
                <select id="form-name-col" value={f.nameColumn} onChange={(e) => set({ nameColumn: e.target.value })} className={`${ui.field} pr-9`}>
                  <option value="">(không có)</option>
                  {columns.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
          )}

          <section className="space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-navy-900">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <input type="checkbox" checked={f.confirmEnabled} onChange={(e) => set({ confirmEnabled: e.target.checked })} /> Gửi mail xác nhận cho người điền
            </label>
            {f.confirmEnabled && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Mẫu:</span>
                  {(templates ?? []).map((t) => (
                    <button key={t.id} type="button" onClick={() => preset(t)} className="rounded-full bg-white px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100 dark:bg-navy-800 dark:text-slate-300">{t.name}</button>
                  ))}
                </div>
                <input value={f.confirmSubject} onChange={(e) => set({ confirmSubject: e.target.value })} placeholder="Tiêu đề mail" aria-label="Tiêu đề mail xác nhận" className={ui.field} />
                {converting ? (
                  <p className="flex items-center gap-2 py-4 text-sm text-slate-500 dark:text-slate-400"><Loader2 size={16} className="animate-spin" /> Đang chuyển nội dung sang HTML…</p>
                ) : (
                  <HtmlBodyEditor value={f.confirmBody} onChange={(confirmBody) => set({ confirmBody })} club={club} rows={10} />
                )}
                {columns.length > 0 && (
                  <p className="flex flex-wrap gap-1 text-xs text-slate-500 dark:text-slate-400">Biến: {columns.map((c) => <code key={c} className="rounded bg-white px-1 dark:bg-navy-800">{`{{${c}}}`}</code>)}</p>
                )}
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <label htmlFor="form-cap">Tối đa mỗi ngày</label>
                  <input id="form-cap" type="number" min={1} max={500} value={f.dailyCap} onChange={(e) => set({ dailyCap: Number(e.target.value) })} className={`${ui.fieldBox} w-24`} />
                  <span>mail xác nhận</span>
                </div>
              </>
            )}
          </section>

          <div>
            <label htmlFor="form-notify" className={ui.label}>Báo ban tổ chức khi có lượt điền mới (email, cách nhau bằng dấu phẩy; để trống nếu không cần)</label>
            <input id="form-notify" value={notify} onChange={(e) => setNotify(e.target.value)} placeholder="btc@gmail.com, truongban@gmail.com" className={ui.field} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={f.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> Đang bật (kiểm tra Sheet mỗi 5 phút)
          </label>
        </div>
        <div className="flex gap-2 border-t border-slate-100 px-5 py-4 dark:border-navy-700">
          <button type="button" onClick={onClose} className={`${ui.button.secondary} flex-1`}>Huỷ</button>
          <button type="submit" disabled={save.isPending} className={`${ui.button.primary} flex-1`}>
            {save.isPending ? <Loader2 size={16} className="animate-spin" /> : null} {form ? 'Lưu' : 'Thêm form'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** A form's failed mails: who and why, and sending them again (Plan CA). */
function FormFailures({ form, onClose }: { form: MailForm; onClose: () => void }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const { data, isPending } = useMailFormFailures(form.id);
  const act = useMailFormAction();
  const retry = async () => {
    try {
      const r = await act.mutateAsync({ action: 'retry', id: form.id });
      toast.success(`Đang gửi lại ${(r as { retried: number }).retried} mail`);
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  return (
    <Modal open onClose={onClose} label={`Mail lỗi của form ${form.name}`} className="max-w-lg modal-sheet max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none">
      <div className="flex max-h-[80vh] flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
          <h3 className="min-w-0 truncate text-base font-bold text-slate-800 dark:text-slate-100">{form.failed} mail lỗi: {form.name}</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className={ui.iconButton}><X size={18} /></button>
        </div>
        {isPending ? <Spinner /> : (
          <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-navy-700" data-testid="form-failures">
            {(data ?? []).map((m) => (
              <li key={m.id} className="px-5 py-3">
                <p className="break-all text-sm font-medium text-slate-800 dark:text-slate-100">{m.email} <span className="font-normal text-slate-500 dark:text-slate-400">({m.kind === 'confirm' ? 'mail xác nhận' : 'tin cho ban tổ chức'})</span></p>
                <p className="mt-0.5 break-words text-xs text-rose-700 dark:text-rose-300">{m.error}</p>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2 border-t border-slate-100 px-5 py-4 dark:border-navy-700">
          <button type="button" onClick={() => void retry()} disabled={act.isPending || isPending} className={`${ui.button.primary} flex-1`}>
            {act.isPending ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={16} />} Gửi lại {form.failed} mail
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Forms that mail by themselves (Plan AB part 2). */
export function FormsPanel() {
  const { data: forms, isPending, isError, refetch } = useMailForms();
  const { data: google } = useGoogleStatus();
  const act = useMailFormAction();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const [editing, setEditing] = useState<MailForm | 'new' | null>(null);
  const [params, setParams] = useSearchParams();
  const linkedForm = Number(params.get('form')) || null;
  const failuresOf = params.get('failures') === '1' ? linkedForm : null;
  const setFailuresOf = (id: number | null) => {
    const next = new URLSearchParams(params);
    if (id !== null) {
      next.set('form', String(id));
      next.set('failures', '1');
    } else next.delete('failures');
    setParams(next, { replace: true });
  };
  const failing = forms?.find((f) => f.id === failuresOf && f.failed > 0);
  const linked = forms?.some((f) => f.id === linkedForm);
  useEffect(() => {
    if (linked && linkedForm && !failuresOf) document.getElementById(`mail-form-${linkedForm}`)?.scrollIntoView({ block: 'nearest' });
  }, [linked, linkedForm, failuresOf]);

  const run = async (f: MailForm, action: 'check' | 'delete') => {
    if (action === 'delete' && !(await confirm(`Xoá form "${f.name}"? Hệ thống ngừng theo dõi Sheet này.`, { title: 'Xoá form', danger: true, confirmText: 'Xoá' }))) return;
    try {
      const r = await act.mutateAsync({ action, id: f.id });
      if (action === 'check') {
        const updated = r as MailForm;
        if (updated.lastError) toast.error(updated.lastError);
        else toast.success(`Đã đọc Sheet: ${updated.seen} câu trả lời`);
      }
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="space-y-3" data-testid="forms-panel">
      {linkedForm && forms && !forms.some((f) => f.id === linkedForm) && (
        <p role="status" className={ui.card}>Form trong thông báo không còn. Chọn form khác trong danh sách.</p>
      )}
      <GoogleBanner />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm text-slate-500 dark:text-slate-400">
          Mỗi phút hệ thống đọc Sheet câu trả lời của Google Form: người mới điền nhận mail xác nhận, ban tổ chức nhận tin báo.
        </p>
        <button type="button" onClick={() => setEditing('new')} disabled={!google?.configured} className={`${ui.button.primary} w-full sm:w-auto`}><Plus size={16} /> Thêm form</button>
      </div>
      {isPending ? (
        <Spinner />
      ) : isError && !forms ? (
        <ErrorState detail="Chưa tải được danh sách Form tự động." retry={() => void refetch()} />
      ) : !forms?.length ? (
        <EmptyState title="Chưa có Form tự động"
          detail={google?.configured ? 'Kết nối Sheet câu trả lời để hệ thống gửi mail khi có người điền.' : 'Kết nối Google trước khi thêm Form.'}
          action={google?.configured && <button type="button" className={ui.button.primary} onClick={() => setEditing('new')}>Thêm form</button>} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {forms.map((f) => (
            <section key={f.id} id={`mail-form-${f.id}`} className={`${ui.card} flex min-w-0 flex-col gap-3 ${linkedForm === f.id ? 'ring-2 ring-brand-600' : ''}`} data-testid="mail-form">
              <div className="flex items-center gap-2">
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${f.enabled ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300'}`}>{f.enabled ? 'Đang bật' : 'Tắt'}</span>
                <p className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800 dark:text-slate-100">{f.name}</p>
                <MoreMenu
                  label={`Thao tác với form ${f.name}`}
                  items={[
                    { label: 'Sửa form', icon: Pencil, onClick: () => setEditing(f) },
                    { label: 'Xoá form', icon: Trash2, onClick: () => void run(f, 'delete'), danger: true },
                  ]}
                />
              </div>
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[
                  ['Câu trả lời', String(f.seen)],
                  ['Xác nhận hôm nay', f.confirmEnabled ? `${f.sentToday}/${f.dailyCap}` : 'Tắt'],
                  ['Đọc lần cuối', when(f.lastCheckedAt)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-navy-900/60">
                    <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">{k}</dt>
                    <dd className="mt-0.5 text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">{v}</dd>
                  </div>
                ))}
              </dl>
              {f.notifyEmails.length > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">Báo {f.notifyEmails.length} người ban tổ chức khi có người điền.</p>}
              {f.waiting > 0 && <p className="text-xs text-slate-600 dark:text-slate-300" data-testid="form-waiting">{f.waiting} mail đang chờ gửi. Mail vượt giới hạn ngày sẽ gửi dần vào những ngày sau.</p>}
              {f.badAddresses > 0 && <p className="text-xs text-amber-700 dark:text-amber-300" data-testid="form-bad">{f.badAddresses} câu trả lời có địa chỉ email không dùng được, không gửi xác nhận được.</p>}
              {f.failed > 0 && (
                <button type="button" onClick={() => setFailuresOf(f.id)} className="-my-1 self-start py-1 text-left text-xs font-semibold text-rose-700 hover:underline dark:text-rose-300" data-testid="form-failed">
                  {f.failed} mail lỗi: xem và gửi lại
                </button>
              )}
              {f.lastError && <p className="flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400"><AlertTriangle size={13} className="shrink-0" /> {f.lastError}</p>}
              <button type="button" onClick={() => void run(f, 'check')} disabled={act.isPending} className={`${ui.button.secondarySm} mt-auto w-full`}><RefreshCw size={14} /> Kiểm tra ngay</button>
            </section>
          ))}
        </div>
      )}
      {editing && <FormDialog form={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {failing && <FormFailures form={failing} onClose={() => setFailuresOf(null)} />}
    </div>
  );
}
