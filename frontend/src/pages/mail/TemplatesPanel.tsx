import { friendlyError, templateVariables, type MailStyle, type MailTemplate } from '@hbac/contract';
import { FileText, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useDeleteMailTemplate, useMailTemplates, useSaveMailTemplate } from '../../services/mail-queries';
import { useAppData } from '../../services/queries';
import { MailStyleFields } from './MailStyleFields';
import * as ui from '../../components/ui/styles';
import { Spinner } from '../../components/ui/Spinner';

/**
 * The club's mail templates (Plan AM): what a campaign or a form's
 * confirmation starts from, kept and edited here. {{Cột}} variables are filled
 * from each recipient's row when sent.
 */
export function TemplatesPanel() {
  const { data, isPending } = useMailTemplates();
  const del = useDeleteMailTemplate();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [editing, setEditing] = useState<MailTemplate | 'new' | null>(null);

  const remove = async (t: MailTemplate) => {
    if (!(await confirm(`Xoá mẫu "${t.name}"? Các đợt gửi đã tạo từ mẫu này không bị ảnh hưởng.`, { title: 'Xoá mẫu mail', danger: true, confirmText: 'Xoá' }))) return;
    try {
      await del.mutateAsync(t.id);
      toast.success('Đã xoá mẫu');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <section className={`${ui.card} space-y-3`} data-testid="mail-templates">
      <div className="flex items-center justify-between gap-2">
        <p className={ui.sectionTitle}>Mẫu mail của CLB</p>
        <button type="button" onClick={() => setEditing('new')} className={ui.button.primarySm}>
          <Plus size={16} /> Tạo mẫu
        </button>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Chọn mẫu khi tạo đợt gửi hoặc mail xác nhận của form. Biến như {'{{Họ tên}}'} được điền theo từng người nhận khi gửi.
      </p>
      {isPending && <Spinner />}
      <ul className="divide-y divide-slate-100 dark:divide-navy-700">
        {(data ?? []).map((t) => (
          <li key={t.id} data-testid="mail-template" className="flex items-center gap-3 py-2.5">
            <FileText size={18} className="shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{t.name}</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{t.subject || 'Chưa có tiêu đề'}</p>
            </div>
            <button type="button" onClick={() => setEditing(t)} aria-label={`Sửa mẫu ${t.name}`} className={ui.iconButton}>
              <Pencil size={16} />
            </button>
            <button type="button" onClick={() => void remove(t)} aria-label={`Xoá mẫu ${t.name}`} className={`${ui.iconButton} hover:!text-rose-600`}>
              <Trash2 size={16} />
            </button>
          </li>
        ))}
        {data && data.length === 0 && <li className="py-4 text-center text-sm text-slate-400">Chưa có mẫu nào.</li>}
      </ul>
      {editing && <TemplateEditor template={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

/** Name, subject and body of one template; the body is Markdown, as in a campaign. */
export function TemplateEditor({ template, initial, onClose }: { template: MailTemplate | null; initial?: { subject: string; body: string; style?: MailStyle }; onClose: () => void }) {
  const save = useSaveMailTemplate();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [name, setName] = useState(template?.name ?? '');
  const [subject, setSubject] = useState(template?.subject ?? initial?.subject ?? '');
  const [body, setBody] = useState(template?.body ?? initial?.body ?? '');
  const [style, setStyle] = useState<MailStyle>(template?.style ?? initial?.style ?? { accent: '', header: '', footer: '' });
  const clubName = useAppData().data?.settings.configs.find((x) => x.key === 'CLUB_NAME')?.value?.toString() || 'HBAC';
  const vars = templateVariables(`${subject}\n${body}`);

  const submit = async () => {
    if (!name.trim()) return toast.error('Đặt tên cho mẫu');
    try {
      await save.mutateAsync({ id: template?.id ?? null, data: { name, subject, body, style } });
      toast.success(template ? 'Đã lưu mẫu' : 'Đã tạo mẫu');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/50" onClick={onClose} />
      <form
        role="dialog"
        aria-label={template ? 'Sửa mẫu mail' : 'Tạo mẫu mail'}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="modal-in relative flex max-h-[92dvh] w-full max-w-2xl flex-col gap-3 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-navy-800 sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-bold text-slate-800 dark:text-slate-100">{template ? 'Sửa mẫu mail' : 'Tạo mẫu mail'}</p>
          <button type="button" onClick={onClose} aria-label="Đóng" className={ui.iconButton}><X size={16} /></button>
        </div>
        <label className="block">
          <span className={ui.label}>Tên mẫu</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus className={ui.field} />
        </label>
        <label className="block">
          <span className={ui.label}>Tiêu đề mail</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className={ui.field} />
        </label>
        <label className="block">
          <span className={ui.label}>Nội dung (Markdown: **đậm**, _nghiêng_, ## tiêu đề, - danh sách)</span>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={12} className={`${ui.field} font-mono text-sm`} />
        </label>
        {vars.length > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">Biến trong mẫu: {vars.map((v) => `{{${v}}}`).join(', ')}</p>}
        <details className="rounded-xl border border-slate-200 p-3 dark:border-navy-600">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700 dark:text-slate-200">Khung mail</summary>
          <div className="mt-3"><MailStyleFields value={style} onChange={setStyle} club={clubName} /></div>
        </details>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
          <button type="submit" disabled={save.isPending} className={ui.button.primary}>{template ? 'Lưu mẫu' : 'Tạo mẫu'}</button>
        </div>
      </form>
    </div>
  );
}
